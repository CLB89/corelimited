alter table public.orders
  add column if not exists expires_at timestamptz not null default (now() + interval '30 minutes'),
  add column if not exists reservation_released boolean not null default false,
  add column if not exists stock_finalized boolean not null default false;

create index if not exists orders_expires_at_idx on public.orders(expires_at) where status = 'pending';

create or replace function public.create_checkout_order(p_external_reference text,p_items jsonb,p_allow_test boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_order_id uuid; v_item jsonb; v_product_id text; v_size text; v_quantity integer;
  v_product_name text; v_price numeric(10,2); v_variant_id uuid; v_stock integer; v_reserved integer;
  v_total numeric(10,2) := 0; v_mp_items jsonb := '[]'::jsonb;
begin
  if p_external_reference is null or length(p_external_reference) < 16 then raise exception 'Referência externa inválida'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then raise exception 'Sacola inválida'; end if;
  insert into public.orders(external_reference,total) values(p_external_reference,0) returning id into v_order_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_product_id:=trim(coalesce(v_item->>'productId','')); v_size:=trim(coalesce(v_item->>'size',''));
    if coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]*$' then raise exception 'Quantidade inválida'; end if;
    v_quantity:=(v_item->>'quantity')::integer;
    if v_quantity<1 or v_quantity>10 or length(v_product_id)>80 or length(v_size)>20 then raise exception 'Item inválido'; end if;
    select p.name,p.price,v.id,v.stock,v.reserved into v_product_name,v_price,v_variant_id,v_stock,v_reserved
      from public.products p join public.product_variants v on v.product_id=p.id
      where p.id=v_product_id and v.size=v_size and (p.active=true or (p_allow_test and p.id='checkout-test-2-brl')) for update of v;
    if v_variant_id is null or v_stock-v_reserved<v_quantity then raise exception 'Produto ou estoque indisponível: %/%',v_product_id,v_size; end if;
    update public.product_variants set reserved=reserved+v_quantity,updated_at=now() where id=v_variant_id;
    insert into public.order_items(order_id,product_id,variant_id,product_name,size,quantity,unit_price)
      values(v_order_id,v_product_id,v_variant_id,v_product_name,v_size,v_quantity,v_price);
    v_total:=v_total+(v_price*v_quantity);
    v_mp_items:=v_mp_items||jsonb_build_array(jsonb_build_object('id',v_product_id||'-'||v_size,'title',v_product_name||' • Tam. '||v_size,'quantity',v_quantity,'currency_id','BRL','unit_price',v_price));
  end loop;
  update public.orders set total=v_total,updated_at=now() where id=v_order_id;
  return jsonb_build_object('orderId',v_order_id,'total',v_total,'items',v_mp_items);
end; $$;

create or replace function public.release_checkout_order(p_order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if v_order.id is null or v_order.reservation_released or v_order.stock_finalized then return; end if;
  update public.product_variants v set reserved=greatest(0,v.reserved-oi.quantity),updated_at=now()
    from public.order_items oi where oi.order_id=v_order.id and oi.variant_id=v.id;
  update public.orders set reservation_released=true,status=case when status='pending' then 'cancelled' else status end,updated_at=now() where id=v_order.id;
end; $$;

create or replace function public.finalize_mercadopago_payment(p_external_reference text,p_payment_id text,p_status text,p_customer_email text,p_amount numeric)
returns text language plpgsql security definer set search_path = '' as $$
declare v_order public.orders%rowtype; v_item record;
begin
  if p_status not in ('pending','approved','rejected','cancelled','refunded') then raise exception 'Status inválido'; end if;
  select * into v_order from public.orders where external_reference=p_external_reference for update;
  if v_order.id is null then raise exception 'Pedido não encontrado'; end if;
  if p_status='approved' and round(v_order.total,2)<>round(p_amount,2) then raise exception 'Valor divergente'; end if;
  if p_status='approved' and not v_order.stock_finalized then
    for v_item in select * from public.order_items where order_id=v_order.id loop
      if v_order.reservation_released then
        update public.product_variants set stock=stock-v_item.quantity,updated_at=now() where id=v_item.variant_id and stock>=v_item.quantity;
      else
        update public.product_variants set stock=stock-v_item.quantity,reserved=greatest(0,reserved-v_item.quantity),updated_at=now()
          where id=v_item.variant_id and stock>=v_item.quantity and reserved>=v_item.quantity;
      end if;
      if not found then raise exception 'Estoque inconsistente'; end if;
    end loop;
    update public.orders set stock_finalized=true where id=v_order.id;
  elsif p_status in ('rejected','cancelled') and not v_order.reservation_released and not v_order.stock_finalized then
    update public.product_variants v set reserved=greatest(0,v.reserved-oi.quantity),updated_at=now()
      from public.order_items oi where oi.order_id=v_order.id and oi.variant_id=v.id;
    update public.orders set reservation_released=true where id=v_order.id;
  end if;
  update public.orders set mercado_pago_payment_id=coalesce(nullif(p_payment_id,''),mercado_pago_payment_id),status=p_status,
    customer_email=nullif(p_customer_email,''),updated_at=now() where id=v_order.id;
  return p_status;
end; $$;

revoke all on function public.create_checkout_order(text,jsonb,boolean) from public,anon,authenticated;
revoke all on function public.release_checkout_order(uuid) from public,anon,authenticated;
revoke all on function public.finalize_mercadopago_payment(text,text,text,text,numeric) from public,anon,authenticated;
grant execute on function public.create_checkout_order(text,jsonb,boolean) to service_role;
grant execute on function public.release_checkout_order(uuid) to service_role;
grant execute on function public.finalize_mercadopago_payment(text,text,text,text,numeric) to service_role;

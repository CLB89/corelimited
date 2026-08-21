create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.release_expired_checkout_orders()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_released integer := 0;
begin
  with expired as materialized (
    select o.id
    from public.orders o
    where o.status = 'pending'
      and o.expires_at <= now()
      and not o.reservation_released
      and not o.stock_finalized
    for update skip locked
  ),
  release_variants as (
    update public.product_variants v
       set reserved = greatest(0, v.reserved - totals.quantity),
           updated_at = now()
      from (
        select oi.variant_id, sum(oi.quantity)::integer as quantity
        from public.order_items oi
        join expired e on e.id = oi.order_id
        group by oi.variant_id
      ) totals
     where v.id = totals.variant_id
     returning v.id
  ),
  cancel_orders as (
    update public.orders o
       set reservation_released = true,
           status = 'cancelled',
           updated_at = now()
     where o.id in (select id from expired)
     returning o.id
  )
  select count(*)::integer into v_released from cancel_orders;

  return v_released;
end;
$function$;

revoke all on function private.release_expired_checkout_orders() from public, anon, authenticated;
grant execute on function private.release_expired_checkout_orders() to service_role;

do $schedule$
begin
  if not exists (
    select 1 from cron.job
    where jobname = 'core-release-expired-checkout-reservations'
  ) then
    perform cron.schedule(
      'core-release-expired-checkout-reservations',
      '*/5 * * * *',
      'select private.release_expired_checkout_orders();'
    );
  end if;
end;
$schedule$;

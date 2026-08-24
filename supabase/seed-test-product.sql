insert into public.products(id,sku,name,category,color,description,price,image_url,badge,featured,active)
values('checkout-test-2-brl','CORE-TEST-002','Produto de Homologação','casual','Teste','Produto interno de R$ 2 para homologar o Checkout Pro. Não enviar.',2.00,'/products/runner-black.jpeg','Homologação',999,false)
on conflict(id) do update set price=excluded.price,description=excluded.description,active=false,updated_at=now();

insert into public.product_variants(product_id,size,stock,reserved)
values('checkout-test-2-brl','Único',10,0)
on conflict(product_id,size) do update set stock=10,reserved=least(public.product_variants.reserved,10),updated_at=now();

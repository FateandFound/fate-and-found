-- Fate & Found order management foundation.
-- Orders are created only by the trusted create-order Edge Function.
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 order_number text not null unique,
 customer_name text not null,
 customer_email text not null,
 customer_phone text,
 fulfilment_method text not null check (fulfilment_method in ('pickup','shipping')),
 shipping_address jsonb,
 customer_note text,
 subtotal numeric(10,2) not null check (subtotal >= 0),
 total numeric(10,2) not null check (total >= 0),
 currency text not null default 'NZD' check (currency='NZD'),
 payment_status text not null default 'pending' check (payment_status in ('pending','paid','failed','refunded')),
 payment_method text,
 order_status text not null default 'awaiting_payment' check (order_status in ('awaiting_payment','processing','ready_for_collection','dispatched','completed','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint shipping_address_required check (fulfilment_method <> 'shipping' or shipping_address is not null)
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid references public.products(id) on delete set null,
 product_name text not null,
 product_sku text,
 quantity integer not null check (quantity > 0),
 unit_price numeric(10,2) not null check (unit_price >= 0),
 line_total numeric(10,2) not null check (line_total >= 0),
 created_at timestamptz not null default now()
);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(order_status,payment_status);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
drop policy if exists "Admins can view orders" on public.orders;
create policy "Admins can view orders" on public.orders for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders" on public.orders for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
drop policy if exists "Admins can view order items" on public.order_items;
create policy "Admins can view order items" on public.order_items for select to authenticated using (public.is_fate_found_admin());
revoke all on public.orders from anon, authenticated;
revoke all on public.order_items from anon, authenticated;
grant select, update on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant all on public.orders, public.order_items to service_role;

-- Release reserved one-off pieces if an admin cancels an order.
create or replace function public.release_cancelled_order_stock()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.order_status='cancelled' and old.order_status is distinct from 'cancelled' then
  update public.products p set stock_status='available'
  where p.id in (select oi.product_id from public.order_items oi where oi.order_id=new.id and oi.product_id is not null)
    and p.stock_status='reserved';
 end if;
 return new;
end;
$$;
drop trigger if exists release_cancelled_order_stock_trigger on public.orders;
create trigger release_cancelled_order_stock_trigger after update of order_status on public.orders
for each row execute function public.release_cancelled_order_stock();

-- Atomic one-off stock reservation and order creation. Only service_role may execute this RPC.
create or replace function public.create_store_order(
 p_customer_name text,p_customer_email text,p_customer_phone text,
 p_fulfilment_method text,p_shipping_address jsonb,p_customer_note text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_order_id uuid;
 v_order_number text;
 v_subtotal numeric(10,2):=0;
 v_item jsonb;
 v_product record;
begin
 if length(trim(coalesce(p_customer_name,''))) not between 2 and 120 then raise exception 'Enter your full name.'; end if;
 if length(trim(coalesce(p_customer_email,''))) not between 5 and 254 or position('@' in p_customer_email)=0 then raise exception 'Enter a valid email address.'; end if;
 if p_fulfilment_method is null or p_fulfilment_method not in ('pickup','shipping') then raise exception 'Choose a valid fulfilment method.'; end if;
 if p_fulfilment_method='shipping' and (p_shipping_address is null or jsonb_typeof(p_shipping_address)<>'object') then raise exception 'A delivery address is required.'; end if;
 if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Your bag is empty or contains invalid items.'; end if;
 if jsonb_array_length(p_items) not between 1 and 30 then raise exception 'Your bag is empty or contains too many items.'; end if;
 if exists(select 1 from jsonb_array_elements(p_items) e group by e.value->>'product_id' having count(*)>1) then raise exception 'Your bag contains a duplicate item.'; end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if (v_item->>'quantity') is distinct from '1' then raise exception 'Each pre-loved item can only be ordered once.'; end if;
  select id,name,price,stock_status,is_published into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
  if not found or v_product.is_published is distinct from true or v_product.stock_status is distinct from 'available' then raise exception 'One of the selected pieces is no longer available. Please refresh your bag.'; end if;
  v_subtotal:=v_subtotal+v_product.price;
 end loop;
 v_order_number:='FF-'||to_char(now() at time zone 'UTC','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.orders(order_number,customer_name,customer_email,customer_phone,fulfilment_method,shipping_address,customer_note,subtotal,total)
 values(v_order_number,trim(p_customer_name),lower(trim(p_customer_email)),nullif(trim(coalesce(p_customer_phone,'')),''),p_fulfilment_method,p_shipping_address,nullif(trim(coalesce(p_customer_note,'')),''),v_subtotal,v_subtotal)
 returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  select id,name,price into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
  insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,line_total)
  values(v_order_id,v_product.id,v_product.name,1,v_product.price,v_product.price);
  update public.products set stock_status='reserved' where id=v_product.id;
 end loop;
 return jsonb_build_object('id',v_order_id,'order_number',v_order_number,'total',v_subtotal,'currency','NZD');
end;
$$;
revoke all on function public.create_store_order(text,text,text,text,jsonb,text,jsonb) from public,anon,authenticated;
grant execute on function public.create_store_order(text,text,text,text,jsonb,text,jsonb) to service_role;

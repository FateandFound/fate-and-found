-- Weight-based domestic shipping for Fate & Found.
alter table public.products
  add column if not exists weight_grams integer not null default 500
  check (weight_grams between 1 and 20000);

alter table public.orders
  add column if not exists shipping_cost numeric(10,2) not null default 0 check (shipping_cost >= 0),
  add column if not exists shipping_weight_grams integer not null default 0 check (shipping_weight_grams >= 0),
  add column if not exists shipping_rural boolean not null default false;

alter table public.order_items
  add column if not exists weight_grams integer not null default 500 check (weight_grams > 0);

create table if not exists public.shipping_settings (
  id boolean primary key default true check (id = true),
  free_shipping_threshold numeric(10,2) not null default 100 check (free_shipping_threshold >= 0),
  weight_rates jsonb not null default '[
    {"max_grams":500,"price":9.50},
    {"max_grams":1000,"price":12.50},
    {"max_grams":2000,"price":15.50},
    {"max_grams":3000,"price":18.50},
    {"max_grams":5000,"price":22.50}
  ]'::jsonb,
  rural_surcharge numeric(10,2) not null default 6.00 check (rural_surcharge >= 0),
  updated_at timestamptz not null default now()
);
insert into public.shipping_settings(id) values(true) on conflict(id) do nothing;

alter table public.shipping_settings enable row level security;
drop policy if exists "Public can read shipping settings" on public.shipping_settings;
create policy "Public can read shipping settings" on public.shipping_settings for select to anon, authenticated using (true);
drop policy if exists "Admins can update shipping settings" on public.shipping_settings;
create policy "Admins can update shipping settings" on public.shipping_settings for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.shipping_settings from anon, authenticated;
grant select on public.shipping_settings to anon, authenticated;
grant update on public.shipping_settings to authenticated;

create or replace function public.create_store_order(
 p_customer_name text,p_customer_email text,p_customer_phone text,
 p_fulfilment_method text,p_shipping_address jsonb,p_customer_note text,p_items jsonb,
 p_shipping_rural boolean default false
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 v_order_id uuid;
 v_order_number text;
 v_subtotal numeric(10,2):=0;
 v_shipping numeric(10,2):=0;
 v_total_weight integer:=150;
 v_rate numeric(10,2);
 v_threshold numeric(10,2);
 v_rural_surcharge numeric(10,2);
 v_rates jsonb;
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
 select free_shipping_threshold,rural_surcharge,weight_rates into v_threshold,v_rural_surcharge,v_rates from public.shipping_settings where id=true;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if (v_item->>'quantity') is distinct from '1' then raise exception 'Each pre-loved item can only be ordered once.'; end if;
  select id,name,price,stock_status,is_published,weight_grams into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
  if not found or v_product.is_published is distinct from true or v_product.stock_status is distinct from 'available' then raise exception 'One of the selected pieces is no longer available. Please refresh your bag.'; end if;
  v_subtotal:=v_subtotal+v_product.price;
  v_total_weight:=v_total_weight+v_product.weight_grams;
 end loop;
 if p_fulfilment_method='shipping' then
  if v_total_weight > 5000 then raise exception 'This parcel is over 5kg. Please contact Fate & Found to arrange delivery.'; end if;
  if v_subtotal < v_threshold then
   select (r->>'price')::numeric into v_rate
   from jsonb_array_elements(v_rates) r
   where (r->>'max_grams')::integer >= v_total_weight
   order by (r->>'max_grams')::integer limit 1;
   if v_rate is null then raise exception 'This parcel is over 5kg. Please contact Fate & Found to arrange delivery.'; end if;
   v_shipping:=v_rate;
  end if;
  if coalesce(p_shipping_rural,false) then v_shipping:=v_shipping+v_rural_surcharge; end if;
 end if;
 v_order_number:='FF-'||to_char(now() at time zone 'UTC','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.orders(order_number,customer_name,customer_email,customer_phone,fulfilment_method,shipping_address,customer_note,subtotal,shipping_cost,shipping_weight_grams,shipping_rural,total)
 values(v_order_number,trim(p_customer_name),lower(trim(p_customer_email)),nullif(trim(coalesce(p_customer_phone,'')),''),p_fulfilment_method,p_shipping_address,nullif(trim(coalesce(p_customer_note,'')),''),v_subtotal,v_shipping,case when p_fulfilment_method='shipping' then v_total_weight else 0 end,coalesce(p_shipping_rural,false),v_subtotal+v_shipping)
 returning id into v_order_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  select id,name,price,weight_grams into v_product from public.products where id=(v_item->>'product_id')::uuid for update;
  insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,line_total,weight_grams)
  values(v_order_id,v_product.id,v_product.name,1,v_product.price,v_product.price,v_product.weight_grams);
  update public.products set stock_status='reserved' where id=v_product.id;
 end loop;
 return jsonb_build_object('id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,'shipping_cost',v_shipping,'total',v_subtotal+v_shipping,'shipping_weight_grams',case when p_fulfilment_method='shipping' then v_total_weight else 0 end,'currency','NZD');
end;
$$;
revoke all on function public.create_store_order(text,text,text,text,jsonb,text,jsonb) from public,anon,authenticated;
revoke all on function public.create_store_order(text,text,text,text,jsonb,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.create_store_order(text,text,text,text,jsonb,text,jsonb,boolean) to service_role;

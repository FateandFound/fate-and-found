-- Back-in-stock request queue for one-off pre-loved pieces.
create table if not exists public.back_in_stock_alerts (
 id uuid primary key default gen_random_uuid(),
 product_id uuid references public.products(id) on delete set null,
 product_name text not null,
 customer_email text not null check (length(customer_email) between 5 and 254),
 status text not null default 'waiting' check (status in ('waiting','ready_to_contact','contacted','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(product_id, customer_email)
);
create index if not exists back_in_stock_alerts_status_created_idx on public.back_in_stock_alerts(status,created_at desc);
create index if not exists back_in_stock_alerts_product_idx on public.back_in_stock_alerts(product_id);
alter table public.back_in_stock_alerts enable row level security;
drop policy if exists "Admins can manage back in stock alerts" on public.back_in_stock_alerts;
create policy "Admins can manage back in stock alerts" on public.back_in_stock_alerts for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.back_in_stock_alerts from anon, authenticated;
grant select,update,delete on public.back_in_stock_alerts to authenticated;
grant all on public.back_in_stock_alerts to service_role;

create or replace function public.request_back_in_stock_alert(p_product_id uuid,p_email text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_product record; v_alert_id uuid;
begin
 if length(trim(coalesce(p_email,''))) not between 5 and 254 or trim(p_email) !~* '^[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}$' then
  raise exception 'Enter a valid email address.';
 end if;
 select id,name,stock_status,is_published into v_product from public.products where id=p_product_id;
 if not found or v_product.is_published is distinct from true then raise exception 'This item is no longer listed.'; end if;
 if v_product.stock_status='available' then raise exception 'This piece is already available. Refresh the shop to view it.'; end if;
 insert into public.back_in_stock_alerts(product_id,product_name,customer_email)
 values(v_product.id,v_product.name,lower(trim(p_email)))
 on conflict(product_id,customer_email) do update set
  status=case when public.back_in_stock_alerts.status='cancelled' then 'waiting' else public.back_in_stock_alerts.status end,
  updated_at=now()
 returning id into v_alert_id;
 return v_alert_id;
end;
$$;
revoke all on function public.request_back_in_stock_alert(uuid,text) from public,anon,authenticated;
grant execute on function public.request_back_in_stock_alert(uuid,text) to anon,authenticated;

-- Extend the private notification feed with customer stock requests and restock events.
alter table public.admin_notifications drop constraint if exists admin_notifications_event_type_check;
alter table public.admin_notifications add constraint admin_notifications_event_type_check
 check (event_type in ('new_order','order_updated','new_review','new_return','new_seller_swap','new_intake','stock_alert','stock_available'));

create or replace function public.record_back_in_stock_alert_notification()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.admin_notifications(event_key,event_type,title,message,target_url,entity_id)
 values('stock-alert:new:'||new.id::text,'stock_alert','New back-in-stock request',
 'A customer wants to be contacted if "'||left(new.product_name,120)||'" becomes available.',
 '/fate-and-found/admin/back-in-stock/',new.id)
 on conflict(event_key) do nothing;
 return new;
end;
$$;
drop trigger if exists back_in_stock_alert_notification on public.back_in_stock_alerts;
create trigger back_in_stock_alert_notification after insert on public.back_in_stock_alerts
for each row execute function public.record_back_in_stock_alert_notification();

create or replace function public.mark_back_in_stock_alerts_ready()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_count integer;
begin
 if new.stock_status='available' and old.stock_status is distinct from 'available' then
  update public.back_in_stock_alerts set status='ready_to_contact',updated_at=now()
  where product_id=new.id and status='waiting';
  get diagnostics v_count = row_count;
  if v_count>0 then
   insert into public.admin_notifications(event_key,event_type,title,message,target_url,entity_id)
   values('stock-alert:available:'||new.id::text||':'||to_char(now(),'YYYYMMDDHH24MISS'),'stock_available','A requested piece is available again',
   v_count||' customer(s) are waiting for "'||left(new.name,120)||'". Open Back-in-stock requests to contact them.',
   '/fate-and-found/admin/back-in-stock/',new.id)
   on conflict(event_key) do nothing;
  end if;
 end if;
 return new;
end;
$$;
drop trigger if exists products_back_in_stock_ready on public.products;
create trigger products_back_in_stock_ready after update of stock_status on public.products
for each row execute function public.mark_back_in_stock_alerts_ready();

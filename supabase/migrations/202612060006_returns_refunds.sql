-- Fate & Found customer return and refund request tracking.
create table if not exists public.return_requests (
 id uuid primary key default gen_random_uuid(),
 request_number text not null unique,
 order_id uuid not null references public.orders(id) on delete cascade,
 order_item_id uuid references public.order_items(id) on delete set null,
 customer_name text not null check (length(trim(customer_name)) between 2 and 120),
 customer_email text not null check (length(trim(customer_email)) between 5 and 254),
 reason text not null check (reason in ('wrong_item','not_as_described','damaged','change_of_mind','other')),
 customer_details text not null check (length(trim(customer_details)) between 10 and 2000),
 status text not null default 'new' check (status in ('new','reviewing','approved','declined','returned','refunded')),
 admin_notes text check (admin_notes is null or length(admin_notes) <= 3000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists return_requests_status_created_idx on public.return_requests(status,created_at desc);
create index if not exists return_requests_order_idx on public.return_requests(order_id);
alter table public.return_requests enable row level security;
drop policy if exists "Admins can view return requests" on public.return_requests;
create policy "Admins can view return requests" on public.return_requests for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can update return requests" on public.return_requests;
create policy "Admins can update return requests" on public.return_requests for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.return_requests from anon,authenticated;
grant select,update on public.return_requests to authenticated;
grant all on public.return_requests to service_role;

create or replace function public.submit_return_request(
 p_order_number text,p_customer_email text,p_order_item_id uuid,p_reason text,p_customer_details text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_order public.orders%rowtype; v_request_number text;
begin
 if length(trim(coalesce(p_order_number,''))) not between 5 and 40 then raise exception 'Enter your order number.'; end if;
 if length(trim(coalesce(p_customer_email,''))) not between 5 and 254 or position('@' in p_customer_email)=0 then raise exception 'Enter the email address used for your order.'; end if;
 if p_reason not in ('wrong_item','not_as_described','damaged','change_of_mind','other') then raise exception 'Choose a valid reason for your request.'; end if;
 if length(trim(coalesce(p_customer_details,''))) not between 10 and 2000 then raise exception 'Please provide between 10 and 2,000 characters of detail.'; end if;
 select * into v_order from public.orders where upper(order_number)=upper(trim(p_order_number)) and lower(customer_email)=lower(trim(p_customer_email));
 if not found then raise exception 'We could not match that order number and email. Check the details and try again.'; end if;
 if p_order_item_id is not null and not exists(select 1 from public.order_items where id=p_order_item_id and order_id=v_order.id) then raise exception 'The selected item does not belong to that order.'; end if;
 v_request_number:='RET-'||to_char(now() at time zone 'UTC','YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 insert into public.return_requests(request_number,order_id,order_item_id,customer_name,customer_email,reason,customer_details)
 values(v_request_number,v_order.id,p_order_item_id,v_order.customer_name,v_order.customer_email,p_reason,trim(p_customer_details));
 return v_request_number;
end;
$$;
revoke all on function public.submit_return_request(text,text,uuid,text,text) from public,authenticated;
grant execute on function public.submit_return_request(text,text,uuid,text,text) to anon,authenticated;

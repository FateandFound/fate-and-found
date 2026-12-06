-- Persist important store events for the private admin notification centre.
create table if not exists public.admin_notifications (
 id uuid primary key default gen_random_uuid(),
 event_key text not null unique,
 event_type text not null check (event_type in ('new_order','order_updated','new_review','new_return','new_seller_swap','new_intake')),
 title text not null check (length(title) between 1 and 180),
 message text not null check (length(message) between 1 and 500),
 target_url text not null,
 entity_id uuid,
 is_read boolean not null default false,
 created_at timestamptz not null default now()
);
create index if not exists admin_notifications_created_idx on public.admin_notifications(created_at desc);
create index if not exists admin_notifications_unread_idx on public.admin_notifications(is_read,created_at desc);
alter table public.admin_notifications enable row level security;
drop policy if exists "Admins can manage notifications" on public.admin_notifications;
create policy "Admins can manage notifications" on public.admin_notifications for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.admin_notifications from anon,authenticated;
grant select,update,delete on public.admin_notifications to authenticated;
grant all on public.admin_notifications to service_role;
create or replace function public.record_admin_notification() returns trigger language plpgsql security definer set search_path=''
as $$
declare v_title text; v_message text; v_type text; v_url text; v_key text; v_id uuid;
begin
 if tg_table_name='orders' then
  v_id:=new.id;
  if tg_op='INSERT' then v_type:='new_order'; v_title:='New order received'; v_message:='A new order has been placed. Open Orders to review the details.'; v_key:='order:new:'||new.id::text;
  else
   if old.order_status is not distinct from new.order_status and old.payment_status is not distinct from new.payment_status then return new; end if;
   v_type:='order_updated'; v_title:='Order updated'; v_message:='An order status or payment status has changed. Review the order.';
   v_key:='order:update:'||new.id::text||':'||coalesce(new.order_status,'')||':'||coalesce(new.payment_status,'');
  end if;
  v_url:='/fate-and-found/admin/orders/';
 elsif tg_table_name='product_reviews' then v_id:=new.id; v_type:='new_review'; v_title:='New customer review'; v_message:='A product review has been submitted and is waiting for moderation.'; v_key:='review:new:'||new.id::text; v_url:='/fate-and-found/admin/reviews/';
 elsif tg_table_name='return_requests' then v_id:=new.id; v_type:='new_return'; v_title:='New return request'; v_message:='A customer has submitted a return or refund request.'; v_key:='return:new:'||new.id::text; v_url:='/fate-and-found/admin/returns/';
 elsif tg_table_name='seller_swap_records' then v_id:=new.id; v_type:='new_seller_swap'; v_title:='New seller or swap record'; v_message:='A new seller submission or swap offer has been recorded.'; v_key:='seller-swap:new:'||new.id::text; v_url:='/fate-and-found/admin/sellers-swaps/';
 elsif tg_table_name='clothing_intake' then v_id:=new.id; v_type:='new_intake'; v_title:='New clothing intake record'; v_message:='A clothing intake record has been added to stock operations.'; v_key:='intake:new:'||new.id::text; v_url:='/fate-and-found/admin/intake/';
 else return new; end if;
 insert into public.admin_notifications(event_key,event_type,title,message,target_url,entity_id) values(v_key,v_type,v_title,v_message,v_url,v_id) on conflict(event_key) do nothing;
 return new;
end;
$$;
drop trigger if exists admin_notification_orders_insert on public.orders;
create trigger admin_notification_orders_insert after insert on public.orders for each row execute function public.record_admin_notification();
drop trigger if exists admin_notification_orders_update on public.orders;
create trigger admin_notification_orders_update after update of order_status,payment_status on public.orders for each row execute function public.record_admin_notification();
drop trigger if exists admin_notification_reviews_insert on public.product_reviews;
create trigger admin_notification_reviews_insert after insert on public.product_reviews for each row execute function public.record_admin_notification();
drop trigger if exists admin_notification_returns_insert on public.return_requests;
create trigger admin_notification_returns_insert after insert on public.return_requests for each row execute function public.record_admin_notification();
drop trigger if exists admin_notification_seller_swap_insert on public.seller_swap_records;
create trigger admin_notification_seller_swap_insert after insert on public.seller_swap_records for each row execute function public.record_admin_notification();
drop trigger if exists admin_notification_intake_insert on public.clothing_intake;
create trigger admin_notification_intake_insert after insert on public.clothing_intake for each row execute function public.record_admin_notification();

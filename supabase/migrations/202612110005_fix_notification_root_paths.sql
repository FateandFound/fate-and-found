-- Move persisted admin notification links to the root GitHub Pages domain.
update public.admin_notifications
set target_url = replace(target_url, '/fate-and-found', '')
where target_url like '/fate-and-found/%';

create or replace function public.record_admin_notification()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_title text;
  v_message text;
  v_type text;
  v_url text;
  v_key text;
  v_id uuid;
begin
  if tg_table_name='orders' then
    v_id:=new.id;
    if tg_op='INSERT' then
      v_type:='new_order';
      v_title:='New order received';
      v_message:='A new order has been placed. Open Orders to review the details.';
      v_key:='order:new:'||new.id::text;
    else
      if old.order_status is not distinct from new.order_status
        and old.payment_status is not distinct from new.payment_status then
        return new;
      end if;
      v_type:='order_updated';
      v_title:='Order updated';
      v_message:='An order status or payment status has changed. Review the order.';
      v_key:='order:update:'||new.id::text||':'||coalesce(new.order_status,'')||':'||coalesce(new.payment_status,'');
    end if;
    v_url:='/admin/orders/';
  elsif tg_table_name='product_reviews' then
    v_id:=new.id; v_type:='new_review'; v_title:='New customer review';
    v_message:='A product review has been submitted and is waiting for moderation.';
    v_key:='review:new:'||new.id::text; v_url:='/admin/reviews/';
  elsif tg_table_name='return_requests' then
    v_id:=new.id; v_type:='new_return'; v_title:='New return request';
    v_message:='A customer has submitted a return or refund request.';
    v_key:='return:new:'||new.id::text; v_url:='/admin/returns/';
  elsif tg_table_name='seller_swap_records' then
    v_id:=new.id; v_type:='new_seller_swap'; v_title:='New seller or swap record';
    v_message:='A new seller submission or swap offer has been recorded.';
    v_key:='seller-swap:new:'||new.id::text; v_url:='/admin/sellers-swaps/';
  elsif tg_table_name='clothing_intake' then
    v_id:=new.id; v_type:='new_intake'; v_title:='New clothing intake record';
    v_message:='A clothing intake record has been added to stock operations.';
    v_key:='intake:new:'||new.id::text; v_url:='/admin/intake/';
  else
    return new;
  end if;

  insert into public.admin_notifications(event_key,event_type,title,message,target_url,entity_id)
  values(v_key,v_type,v_title,v_message,v_url,v_id)
  on conflict(event_key) do nothing;
  return new;
end;
$$;

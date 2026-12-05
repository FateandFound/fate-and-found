-- Fate & Found customer product reviews with verified-order submission and admin moderation.
create table if not exists public.product_reviews (
 id uuid primary key default gen_random_uuid(),
 order_id uuid not null references public.orders(id) on delete cascade,
 product_id uuid not null references public.products(id) on delete cascade,
 reviewer_name text not null check (length(trim(reviewer_name)) between 1 and 120),
 rating smallint not null check (rating between 1 and 5),
 title text not null check (length(trim(title)) between 3 and 100),
 review_text text not null check (length(trim(review_text)) between 10 and 1500),
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint product_reviews_one_per_order_item unique(order_id,product_id)
);
create index if not exists product_reviews_public_idx on public.product_reviews(product_id,created_at desc) where status='approved';
create index if not exists product_reviews_moderation_idx on public.product_reviews(status,created_at desc);
alter table public.product_reviews enable row level security;
drop policy if exists "Anyone can read approved product reviews" on public.product_reviews;
create policy "Anyone can read approved product reviews" on public.product_reviews for select to anon,authenticated using (status='approved');
drop policy if exists "Admins can read all product reviews" on public.product_reviews;
create policy "Admins can read all product reviews" on public.product_reviews for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can moderate product reviews" on public.product_reviews;
create policy "Admins can moderate product reviews" on public.product_reviews for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.product_reviews from anon,authenticated;
grant select on public.product_reviews to anon,authenticated;
grant update on public.product_reviews to authenticated;
grant all on public.product_reviews to service_role;

create or replace function public.submit_product_review(
 p_order_number text,p_customer_email text,p_product_id uuid,p_rating integer,p_title text,p_review_text text
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_order public.orders%rowtype; v_review_id uuid; v_name text;
begin
 if length(trim(coalesce(p_order_number,''))) not between 5 and 40 then raise exception 'Enter a valid order number.'; end if;
 if length(trim(coalesce(p_customer_email,''))) not between 5 and 254 or position('@' in p_customer_email)=0 then raise exception 'Enter the email used for your order.'; end if;
 if p_rating is null or p_rating not between 1 and 5 then raise exception 'Choose a rating from 1 to 5 stars.'; end if;
 if length(trim(coalesce(p_title,''))) not between 3 and 100 then raise exception 'Review title must be between 3 and 100 characters.'; end if;
 if length(trim(coalesce(p_review_text,''))) not between 10 and 1500 then raise exception 'Review must be between 10 and 1,500 characters.'; end if;
 select * into v_order from public.orders
 where upper(order_number)=upper(trim(p_order_number))
 and lower(customer_email)=lower(trim(p_customer_email))
 and payment_status='paid' and order_status='completed';
 if not found then raise exception 'We could not verify a paid, completed order with those details. Please check your order number and email.'; end if;
 if not exists(select 1 from public.order_items where order_id=v_order.id and product_id=p_product_id) then
  raise exception 'That product was not included in this order.';
 end if;
 v_name:=split_part(trim(v_order.customer_name),' ',1);
 insert into public.product_reviews(order_id,product_id,reviewer_name,rating,title,review_text)
 values(v_order.id,p_product_id,v_name,p_rating,trim(p_title),trim(p_review_text))
 returning id into v_review_id;
 return v_review_id;
exception when unique_violation then
 raise exception 'A review has already been submitted for this item and order.';
end;
$$;
revoke all on function public.submit_product_review(text,text,uuid,integer,text,text) from public,authenticated;
grant execute on function public.submit_product_review(text,text,uuid,integer,text,text) to anon,authenticated;

-- Browser push subscriptions for Khatter and a separate in-store Stripe Checkout ledger.
-- This migration deliberately does not alter website orders or the online checkout flow.

create table if not exists public.khatter_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  subscription jsonb not null check (jsonb_typeof(subscription) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists khatter_push_subscriptions_user_idx
  on public.khatter_push_subscriptions(user_id);
alter table public.khatter_push_subscriptions enable row level security;
drop policy if exists "Admins can view own Khatter push subscriptions" on public.khatter_push_subscriptions;
create policy "Admins can view own Khatter push subscriptions"
  on public.khatter_push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()) and public.is_fate_found_admin());
drop policy if exists "Admins can add own Khatter push subscriptions" on public.khatter_push_subscriptions;
create policy "Admins can add own Khatter push subscriptions"
  on public.khatter_push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_fate_found_admin());
drop policy if exists "Admins can update own Khatter push subscriptions" on public.khatter_push_subscriptions;
create policy "Admins can update own Khatter push subscriptions"
  on public.khatter_push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()) and public.is_fate_found_admin())
  with check (user_id = (select auth.uid()) and public.is_fate_found_admin());
drop policy if exists "Admins can remove own Khatter push subscriptions" on public.khatter_push_subscriptions;
create policy "Admins can remove own Khatter push subscriptions"
  on public.khatter_push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_fate_found_admin());
revoke all on public.khatter_push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.khatter_push_subscriptions to authenticated;
grant all on public.khatter_push_subscriptions to service_role;

create table if not exists public.finance_in_store_payments (
  id uuid primary key default gen_random_uuid(),
  amount numeric(12,2) not null check (amount >= 0.50),
  description text not null check (length(trim(description)) between 1 and 160),
  customer_name text,
  customer_email text,
  reference text,
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text,
  payment_status text not null default 'pending'
    check (payment_status in ('pending','paid','failed','expired')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists finance_in_store_payments_created_idx
  on public.finance_in_store_payments(created_at desc);
alter table public.finance_in_store_payments enable row level security;
drop policy if exists "Admins can view in-store payments" on public.finance_in_store_payments;
create policy "Admins can view in-store payments"
  on public.finance_in_store_payments for select to authenticated
  using (public.is_fate_found_admin());
revoke all on public.finance_in_store_payments from anon, authenticated;
grant select on public.finance_in_store_payments to authenticated;
grant all on public.finance_in_store_payments to service_role;

-- Finance reconciliation additions: idempotent Stripe refund register.
-- Existing orders, payout rows, expenses and receipt files are preserved.
create table if not exists public.finance_refund_adjustments (
  id uuid primary key default gen_random_uuid(),
  stripe_refund_id text not null unique,
  refund_date date not null,
  order_id uuid references public.orders(id) on delete set null,
  order_number text,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'NZD' check (currency = 'NZD'),
  reason text,
  status text not null default 'succeeded' check (status in ('pending','requires_action','succeeded','failed','canceled')),
  source text not null default 'stripe_csv' check (source in ('stripe_csv','manual_import','stripe_webhook')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_refund_adjustments_date_idx
  on public.finance_refund_adjustments(refund_date desc);
create index if not exists finance_refund_adjustments_order_idx
  on public.finance_refund_adjustments(order_id);
alter table public.finance_refund_adjustments enable row level security;
drop policy if exists "Admins can view finance refund adjustments" on public.finance_refund_adjustments;
create policy "Admins can view finance refund adjustments"
  on public.finance_refund_adjustments for select to authenticated
  using (public.is_fate_found_admin());
drop policy if exists "Admins can add finance refund adjustments" on public.finance_refund_adjustments;
create policy "Admins can add finance refund adjustments"
  on public.finance_refund_adjustments for insert to authenticated
  with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Admins can update finance refund adjustments" on public.finance_refund_adjustments;
create policy "Admins can update finance refund adjustments"
  on public.finance_refund_adjustments for update to authenticated
  using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.finance_refund_adjustments from anon, authenticated;
grant select, insert, update on public.finance_refund_adjustments to authenticated;
grant all on public.finance_refund_adjustments to service_role;

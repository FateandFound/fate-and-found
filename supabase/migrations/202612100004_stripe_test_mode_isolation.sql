-- Isolate Stripe Test transactions from real business finance records.
-- Existing orders and refunds are classified as Live to preserve historical accounting.
alter table public.orders
  add column if not exists stripe_payment_mode text not null default 'live'
  check (stripe_payment_mode in ('live','test'));

alter table public.finance_refund_adjustments
  add column if not exists stripe_payment_mode text not null default 'live'
  check (stripe_payment_mode in ('live','test'));

create index if not exists orders_stripe_payment_mode_created_idx
  on public.orders(stripe_payment_mode, created_at desc);

create index if not exists finance_refund_adjustments_mode_date_idx
  on public.finance_refund_adjustments(stripe_payment_mode, refund_date desc);

comment on column public.orders.stripe_payment_mode is
  'Stripe environment used for checkout. Existing records default to live; test orders are excluded from business finance reports.';
comment on column public.finance_refund_adjustments.stripe_payment_mode is
  'Stripe environment associated with the refund. Test refunds are excluded from business finance reports.';

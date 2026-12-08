-- Stripe Checkout payment references for Fate & Found orders.
alter table public.orders
  add column if not exists stripe_checkout_session_id text,
  add column if not exists stripe_payment_intent_id text;

create unique index if not exists orders_stripe_checkout_session_id_uidx
  on public.orders(stripe_checkout_session_id)
  where stripe_checkout_session_id is not null;

create unique index if not exists orders_stripe_payment_intent_id_uidx
  on public.orders(stripe_payment_intent_id)
  where stripe_payment_intent_id is not null;

comment on column public.orders.stripe_checkout_session_id is 'Stripe Checkout Session ID; set by the trusted create-order Edge Function.';
comment on column public.orders.stripe_payment_intent_id is 'Stripe PaymentIntent ID recorded by the verified Stripe webhook.';

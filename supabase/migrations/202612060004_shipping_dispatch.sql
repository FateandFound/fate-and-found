-- Fate & Found shipping and dispatch details for customer orders.
alter table public.orders
  add column if not exists shipping_carrier text,
  add column if not exists tracking_number text,
  add column if not exists tracking_url text,
  add column if not exists dispatched_at timestamptz;

alter table public.orders
  drop constraint if exists orders_shipping_carrier_length_check,
  add constraint orders_shipping_carrier_length_check check (shipping_carrier is null or length(shipping_carrier) <= 100),
  drop constraint if exists orders_tracking_number_length_check,
  add constraint orders_tracking_number_length_check check (tracking_number is null or length(tracking_number) <= 120),
  drop constraint if exists orders_tracking_url_length_check,
  add constraint orders_tracking_url_length_check check (tracking_url is null or length(tracking_url) <= 500);

create index if not exists orders_shipping_dispatch_idx
  on public.orders(fulfilment_method, order_status, created_at desc)
  where fulfilment_method = 'shipping';

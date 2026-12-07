-- Stores the shared dashboard PIN as a one-way hash.
-- Only the Edge Function service role can read or write this table.
create table if not exists public.dashboard_pin_config (
  id integer primary key default 1 check (id = 1),
  pin_hash text not null,
  updated_at timestamptz not null default now()
);

alter table public.dashboard_pin_config enable row level security;
revoke all on public.dashboard_pin_config from anon, authenticated;

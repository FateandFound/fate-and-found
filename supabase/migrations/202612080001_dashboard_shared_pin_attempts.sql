-- Shared dashboard PIN attempt tracking. No client role receives table access.
create table if not exists public.dashboard_pin_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists dashboard_pin_attempts_ip_time_idx
  on public.dashboard_pin_attempts (ip_hash, attempted_at desc);

alter table public.dashboard_pin_attempts enable row level security;
revoke all on public.dashboard_pin_attempts from anon, authenticated;

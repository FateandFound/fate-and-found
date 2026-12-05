-- Fate & Found clothing intake: records for stock before it is published.
create table if not exists public.clothing_intake (
 id uuid primary key default gen_random_uuid(),
 item_name text not null check (length(trim(item_name)) between 1 and 140),
 category text not null,
 brand text,
 size text,
 condition text not null check (condition in ('New','Like New','Good','Fair','Poor')),
 source_type text not null default 'purchase' check (source_type in ('purchase','seller_submission','swap','donation','other')),
 source_name text,
 acquisition_cost numeric(10,2) check (acquisition_cost is null or acquisition_cost >= 0),
 intake_status text not null default 'received' check (intake_status in ('received','assessing','cleaning','repair','ready_to_list','listed','rejected')),
 cleaning_required boolean not null default false,
 repair_required boolean not null default false,
 internal_notes text,
 product_id uuid references public.products(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists clothing_intake_status_idx on public.clothing_intake(intake_status,created_at desc);
alter table public.clothing_intake enable row level security;
drop policy if exists "Admins can manage clothing intake" on public.clothing_intake;
create policy "Admins can manage clothing intake" on public.clothing_intake
 for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.clothing_intake from anon,authenticated;
grant select,insert,update,delete on public.clothing_intake to authenticated;
grant all on public.clothing_intake to service_role;

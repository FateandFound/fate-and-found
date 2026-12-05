-- Fate & Found seller submissions and swap offer tracking.
create table if not exists public.seller_swap_records (
 id uuid primary key default gen_random_uuid(),
 record_type text not null check (record_type in ('seller','swap')),
 contact_name text not null check (length(trim(contact_name)) between 1 and 120),
 contact_email text,
 contact_phone text,
 item_description text not null check (length(trim(item_description)) between 1 and 240),
 item_size text,
 item_condition text check (item_condition is null or item_condition in ('New','Like New','Good','Fair','Poor')),
 estimated_value numeric(10,2) check (estimated_value is null or estimated_value >= 0),
 agreed_value numeric(10,2) check (agreed_value is null or agreed_value >= 0),
 status text not null default 'new' check (status in ('new','reviewing','accepted','declined','awaiting_item','item_received','credit_issued','completed','cancelled')),
 notes text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists seller_swap_records_type_status_idx on public.seller_swap_records(record_type,status,created_at desc);
create index if not exists seller_swap_records_email_idx on public.seller_swap_records(lower(contact_email)) where contact_email is not null;
alter table public.seller_swap_records enable row level security;
drop policy if exists "Admins can manage seller swap records" on public.seller_swap_records;
create policy "Admins can manage seller swap records" on public.seller_swap_records
 for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.seller_swap_records from anon,authenticated;
grant select,insert,update,delete on public.seller_swap_records to authenticated;
grant all on public.seller_swap_records to service_role;

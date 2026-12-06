-- Store customer website enquiries for the private admin dashboard.
create table if not exists public.customer_enquiries (
 id uuid primary key default gen_random_uuid(),
 enquiry_type text not null default 'General enquiry' check (char_length(enquiry_type) between 1 and 80),
 customer_name text not null check (char_length(customer_name) between 1 and 100),
 customer_email text not null check (char_length(customer_email) between 3 and 254),
 message text not null check (char_length(message) between 5 and 5000),
 status text not null default 'new' check (status in ('new','in_progress','resolved')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists customer_enquiries_created_at_idx on public.customer_enquiries(created_at desc);
alter table public.customer_enquiries enable row level security;
drop policy if exists "Anyone can submit a customer enquiry" on public.customer_enquiries;
create policy "Anyone can submit a customer enquiry" on public.customer_enquiries for insert to anon, authenticated
 with check (char_length(trim(customer_name)) between 1 and 100 and char_length(trim(customer_email)) between 3 and 254 and char_length(trim(message)) between 5 and 5000 and status='new');
drop policy if exists "Admins can view customer enquiries" on public.customer_enquiries;
create policy "Admins can view customer enquiries" on public.customer_enquiries for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can update customer enquiries" on public.customer_enquiries;
create policy "Admins can update customer enquiries" on public.customer_enquiries for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.customer_enquiries from anon, authenticated;
grant insert on public.customer_enquiries to anon, authenticated;
grant select, update on public.customer_enquiries to authenticated;

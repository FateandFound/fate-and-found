-- Fate & Found finance records: manually recorded business expenses and private receipt storage.
create table if not exists public.finance_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  supplier text not null check (length(trim(supplier)) between 1 and 160),
  category text not null check (category in ('stock_and_sourcing','packaging_and_postage','platform_and_processing_fees','marketing','software_and_subscriptions','travel_and_vehicle','office_and_admin','professional_services','bank_fees','other')),
  description text not null check (length(trim(description)) between 1 and 500),
  amount numeric(12,2) not null check (amount > 0),
  gst_amount numeric(12,2) check (gst_amount is null or (gst_amount >= 0 and gst_amount <= amount)),
  receipt_path text,
  payment_method text not null default 'business_bank' check (payment_method in ('business_bank','business_card','cash','stripe_balance','other')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_expenses_date_idx on public.finance_expenses(expense_date desc);
create index if not exists finance_expenses_category_idx on public.finance_expenses(category);
alter table public.finance_expenses enable row level security;
drop policy if exists "Admins can view finance expenses" on public.finance_expenses;
create policy "Admins can view finance expenses" on public.finance_expenses for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can add finance expenses" on public.finance_expenses;
create policy "Admins can add finance expenses" on public.finance_expenses for insert to authenticated with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Admins can update finance expenses" on public.finance_expenses;
create policy "Admins can update finance expenses" on public.finance_expenses for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.finance_expenses from anon, authenticated;
grant select, insert, update on public.finance_expenses to authenticated;
grant all on public.finance_expenses to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('finance-receipts','finance-receipts',false,10485760,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=10485760,allowed_mime_types=array['application/pdf','image/jpeg','image/png','image/webp'];

drop policy if exists "Admins can view finance receipts" on storage.objects;
create policy "Admins can view finance receipts" on storage.objects for select to authenticated
using (bucket_id='finance-receipts' and public.is_fate_found_admin());
drop policy if exists "Admins can upload finance receipts" on storage.objects;
create policy "Admins can upload finance receipts" on storage.objects for insert to authenticated
with check (bucket_id='finance-receipts' and public.is_fate_found_admin() and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Admins can update finance receipts" on storage.objects;
create policy "Admins can update finance receipts" on storage.objects for update to authenticated
using (bucket_id='finance-receipts' and public.is_fate_found_admin() and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='finance-receipts' and public.is_fate_found_admin() and (storage.foldername(name))[1]=(select auth.uid())::text);

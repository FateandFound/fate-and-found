-- Complete Finance & Tax records for Fate & Found.
-- Adds manual income, document archive, Stripe payout reconciliation and configurable tax settings.
-- Existing finance_expenses records and receipt paths are preserved.

create table if not exists public.finance_income (
  id uuid primary key default gen_random_uuid(),
  income_date date not null default current_date,
  source text not null check (length(trim(source)) between 1 and 160),
  category text not null check (category in ('in_store_sale','other_sales','service_income','other')),
  description text not null check (length(trim(description)) between 1 and 500),
  amount numeric(12,2) not null check (amount > 0),
  gst_amount numeric(12,2) check (gst_amount is null or (gst_amount >= 0 and gst_amount <= amount)),
  payment_method text not null default 'business_bank' check (payment_method in ('business_bank','business_card','cash','stripe_balance','other')),
  reference text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists finance_income_date_idx on public.finance_income(income_date desc);
alter table public.finance_income enable row level security;
drop policy if exists "Admins can view finance income" on public.finance_income;
create policy "Admins can view finance income" on public.finance_income for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can add finance income" on public.finance_income;
create policy "Admins can add finance income" on public.finance_income for insert to authenticated with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Admins can update finance income" on public.finance_income;
create policy "Admins can update finance income" on public.finance_income for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
drop policy if exists "Admins can delete finance income" on public.finance_income;
create policy "Admins can delete finance income" on public.finance_income for delete to authenticated using (public.is_fate_found_admin());
revoke all on public.finance_income from anon, authenticated;
grant select, insert, update, delete on public.finance_income to authenticated;
grant all on public.finance_income to service_role;

-- General financial document archive: supplier invoices, bank statements, tax records and supporting documents.
create table if not exists public.finance_documents (
  id uuid primary key default gen_random_uuid(),
  document_date date not null default current_date,
  document_type text not null check (document_type in ('supplier_invoice','bank_statement','tax_record','accountant_document','other')),
  title text not null check (length(trim(title)) between 1 and 200),
  supplier text,
  reference text,
  amount numeric(12,2) check (amount is null or amount >= 0),
  gst_amount numeric(12,2) check (gst_amount is null or (gst_amount >= 0 and amount is not null and gst_amount <= amount)),
  storage_path text not null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists finance_documents_date_idx on public.finance_documents(document_date desc);
alter table public.finance_documents enable row level security;
drop policy if exists "Admins can view finance documents" on public.finance_documents;
create policy "Admins can view finance documents" on public.finance_documents for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can add finance documents" on public.finance_documents;
create policy "Admins can add finance documents" on public.finance_documents for insert to authenticated with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Admins can delete finance documents" on public.finance_documents;
create policy "Admins can delete finance documents" on public.finance_documents for delete to authenticated using (public.is_fate_found_admin());
revoke all on public.finance_documents from anon, authenticated;
grant select, insert, delete on public.finance_documents to authenticated;
grant all on public.finance_documents to service_role;

-- Manual payout ledger. This does not connect to Stripe automatically; imported/entered payout figures
-- must be matched to Stripe and the business bank statement by an authorised admin.
create table if not exists public.finance_stripe_payouts (
  id uuid primary key default gen_random_uuid(),
  payout_date date not null,
  stripe_payout_id text not null unique,
  gross_amount numeric(12,2) not null check (gross_amount >= 0),
  fees_amount numeric(12,2) not null default 0 check (fees_amount >= 0 and fees_amount <= gross_amount),
  net_amount numeric(12,2) not null check (net_amount >= 0 and net_amount <= gross_amount),
  bank_reference text,
  reconciliation_status text not null default 'unmatched' check (reconciliation_status in ('unmatched','matched','investigate')),
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_stripe_payout_math check (round(gross_amount - fees_amount, 2) = round(net_amount, 2))
);
create index if not exists finance_stripe_payout_date_idx on public.finance_stripe_payouts(payout_date desc);
alter table public.finance_stripe_payouts enable row level security;
drop policy if exists "Admins can view Stripe payouts" on public.finance_stripe_payouts;
create policy "Admins can view Stripe payouts" on public.finance_stripe_payouts for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can add Stripe payouts" on public.finance_stripe_payouts;
create policy "Admins can add Stripe payouts" on public.finance_stripe_payouts for insert to authenticated with check (public.is_fate_found_admin() and created_by = (select auth.uid()));
drop policy if exists "Admins can update Stripe payouts" on public.finance_stripe_payouts;
create policy "Admins can update Stripe payouts" on public.finance_stripe_payouts for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
drop policy if exists "Admins can delete Stripe payouts" on public.finance_stripe_payouts;
create policy "Admins can delete Stripe payouts" on public.finance_stripe_payouts for delete to authenticated using (public.is_fate_found_admin());
revoke all on public.finance_stripe_payouts from anon, authenticated;
grant select, insert, update, delete on public.finance_stripe_payouts to authenticated;
grant all on public.finance_stripe_payouts to service_role;

-- Business tax settings are deliberately unconfirmed until the owner supplies the actual details.
create table if not exists public.finance_settings (
  id integer primary key default 1 check (id = 1),
  gst_registered boolean,
  gst_number text,
  financial_year_start_month integer not null default 4 check (financial_year_start_month between 1 and 12),
  tax_reserve_percent numeric(5,2) check (tax_reserve_percent is null or (tax_reserve_percent >= 0 and tax_reserve_percent <= 100)),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.finance_settings enable row level security;
drop policy if exists "Admins can view finance settings" on public.finance_settings;
create policy "Admins can view finance settings" on public.finance_settings for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can manage finance settings" on public.finance_settings;
create policy "Admins can manage finance settings" on public.finance_settings for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.finance_settings from anon, authenticated;
grant select, insert, update on public.finance_settings to authenticated;
grant all on public.finance_settings to service_role;
insert into public.finance_settings (id, financial_year_start_month)
values (1, 4) on conflict (id) do nothing;

-- Add delete support for expenses and their private receipt files.
drop policy if exists "Admins can delete finance expenses" on public.finance_expenses;
create policy "Admins can delete finance expenses" on public.finance_expenses for delete to authenticated using (public.is_fate_found_admin());
grant delete on public.finance_expenses to authenticated;

drop policy if exists "Admins can delete finance receipts" on storage.objects;
create policy "Admins can delete finance receipts" on storage.objects for delete to authenticated
using (bucket_id = 'finance-receipts' and public.is_fate_found_admin() and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Isolated, admin-only persistence test resources for Fate & Found.
-- These resources are separate from customer, inventory, order and finance records.

create table if not exists public.admin_persistence_audit_tests (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete cascade,
  run_id text not null unique,
  label text not null default 'created',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_persistence_audit_tests enable row level security;

drop policy if exists "Admins can view own persistence audit tests" on public.admin_persistence_audit_tests;
create policy "Admins can view own persistence audit tests"
on public.admin_persistence_audit_tests for select to authenticated
using (public.is_fate_found_admin() and created_by = (select auth.uid()));

drop policy if exists "Admins can create own persistence audit tests" on public.admin_persistence_audit_tests;
create policy "Admins can create own persistence audit tests"
on public.admin_persistence_audit_tests for insert to authenticated
with check (public.is_fate_found_admin() and created_by = (select auth.uid()));

drop policy if exists "Admins can update own persistence audit tests" on public.admin_persistence_audit_tests;
create policy "Admins can update own persistence audit tests"
on public.admin_persistence_audit_tests for update to authenticated
using (public.is_fate_found_admin() and created_by = (select auth.uid()))
with check (public.is_fate_found_admin() and created_by = (select auth.uid()));

drop policy if exists "Admins can delete own persistence audit tests" on public.admin_persistence_audit_tests;
create policy "Admins can delete own persistence audit tests"
on public.admin_persistence_audit_tests for delete to authenticated
using (public.is_fate_found_admin() and created_by = (select auth.uid()));

revoke all on public.admin_persistence_audit_tests from anon, authenticated;
grant select, insert, update, delete on public.admin_persistence_audit_tests to authenticated;
grant all on public.admin_persistence_audit_tests to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('admin-audit-tests', 'admin-audit-tests', false, 1024, array['text/plain'])
on conflict (id) do update
set public = false, file_size_limit = 1024, allowed_mime_types = array['text/plain'];

drop policy if exists "Admins can view own audit test files" on storage.objects;
create policy "Admins can view own audit test files"
on storage.objects for select to authenticated
using (
  bucket_id = 'admin-audit-tests'
  and public.is_fate_found_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins can upload own audit test files" on storage.objects;
create policy "Admins can upload own audit test files"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'admin-audit-tests'
  and public.is_fate_found_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins can update own audit test files" on storage.objects;
create policy "Admins can update own audit test files"
on storage.objects for update to authenticated
using (
  bucket_id = 'admin-audit-tests'
  and public.is_fate_found_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'admin-audit-tests'
  and public.is_fate_found_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Admins can delete own audit test files" on storage.objects;
create policy "Admins can delete own audit test files"
on storage.objects for delete to authenticated
using (
  bucket_id = 'admin-audit-tests'
  and public.is_fate_found_admin()
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

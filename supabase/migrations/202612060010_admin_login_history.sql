-- Record successful Fate & Found admin sign-ins.
create table if not exists public.admin_login_history (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 email text not null,
 logged_in_at timestamptz not null default now()
);
create index if not exists admin_login_history_logged_in_at_idx
 on public.admin_login_history(logged_in_at desc);

alter table public.admin_login_history enable row level security;
drop policy if exists "Admins can view login history" on public.admin_login_history;
create policy "Admins can view login history"
 on public.admin_login_history for select to authenticated
 using (public.is_fate_found_admin());
drop policy if exists "Admins can record logins" on public.admin_login_history;
create policy "Admins can record logins"
 on public.admin_login_history for insert to authenticated
 with check (public.is_fate_found_admin() and user_id = (select auth.uid()));

revoke all on public.admin_login_history from anon, authenticated;
grant select, insert on public.admin_login_history to authenticated;

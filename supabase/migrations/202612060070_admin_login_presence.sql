-- Track live presence for authorised dashboard sessions.
alter table public.admin_login_history
  add column if not exists last_seen_at timestamptz;

create index if not exists admin_login_history_user_login_idx
  on public.admin_login_history(user_id, logged_in_at desc);

drop policy if exists "Admins can update own login presence" on public.admin_login_history;
create policy "Admins can update own login presence"
  on public.admin_login_history for update to authenticated
  using (public.is_fate_found_admin() and user_id = (select auth.uid()))
  with check (public.is_fate_found_admin() and user_id = (select auth.uid()));

grant update (last_seen_at) on public.admin_login_history to authenticated;

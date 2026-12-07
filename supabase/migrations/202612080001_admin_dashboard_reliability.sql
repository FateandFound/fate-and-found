-- Consolidate task INSERT permissions and make dashboard task creation use
-- the authenticated user's linked team identity.
create or replace function public.can_create_team_task()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (
      exists (
        select 1
        from public.admin_users au
        where au.user_id = (select auth.uid())
      )
      or exists (
        select 1
        from public.team_members tm
        where tm.is_active = true
          and (
            tm.auth_user_id = (select auth.uid())
            or lower(trim(tm.email)) =
               lower(trim(coalesce((select auth.jwt())->>'email', '')))
          )
      )
    );
$$;

revoke all on function public.can_create_team_task() from public, anon;
grant execute on function public.can_create_team_task() to authenticated;

do $$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'team_tasks'
      and cmd = 'INSERT'
  loop
    execute format('drop policy if exists %I on public.team_tasks', p.policyname);
  end loop;
end;
$$;

create policy "Authorised team members can create own tasks"
on public.team_tasks
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and public.can_create_team_task()
);

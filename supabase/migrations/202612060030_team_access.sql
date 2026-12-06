-- Fate & Found team access. Existing admin_users records remain authorised.
create table if not exists public.team_members (
  email text primary key check (email = lower(trim(email))),
  display_name text not null,
  role text not null check (role in ('owner','employee')),
  is_active boolean not null default true,
  invited_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

alter table public.team_members enable row level security;

insert into public.team_members (email, display_name, role, is_active)
values
 ('fateandfound1@gmail.com', 'Owner · Business account', 'owner', true),
 ('keianamw@gmail.com', 'Owner · Personal account', 'owner', true),
 ('rukumoanaoneroawainohu@gmail.com', 'Manager · The Help', 'owner', true)
on conflict (email) do update
set display_name = excluded.display_name,
    role = 'owner',
    is_active = true;

create or replace function public.is_fate_found_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    exists (
      select 1 from public.admin_users
      where user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.team_members
      where email = lower(coalesce((select auth.jwt())->>'email',''))
        and is_active = true
    );
$$;

create or replace function public.is_fate_found_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.team_members
    where email = lower(coalesce((select auth.jwt())->>'email',''))
      and role = 'owner'
      and is_active = true
  );
$$;

revoke all on function public.is_fate_found_admin() from public, anon;
grant execute on function public.is_fate_found_admin() to authenticated;
revoke all on function public.is_fate_found_owner() from public, anon;
grant execute on function public.is_fate_found_owner() to authenticated;

drop policy if exists "Admins can view team members" on public.team_members;
create policy "Admins can view team members"
on public.team_members for select to authenticated
using (public.is_fate_found_admin());

revoke all on public.team_members from anon, authenticated;
grant select on public.team_members to authenticated;
grant all on public.team_members to service_role;

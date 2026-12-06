-- Private team profiles and avatar storage for Fate & Found administration.
create table if not exists public.team_member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_path text,
  avatar_shape text not null default 'circle'
    check (avatar_shape in ('circle','heart','diamond','flower','square','star')),
  updated_at timestamptz not null default now()
);
alter table public.team_member_profiles enable row level security;
drop policy if exists "Admins can view team profiles" on public.team_member_profiles;
create policy "Admins can view team profiles" on public.team_member_profiles
  for select to authenticated using (public.is_fate_found_admin());
drop policy if exists "Admins can create own profile" on public.team_member_profiles;
create policy "Admins can create own profile" on public.team_member_profiles
  for insert to authenticated with check (public.is_fate_found_admin() and user_id = (select auth.uid()));
drop policy if exists "Admins can update own profile" on public.team_member_profiles;
create policy "Admins can update own profile" on public.team_member_profiles
  for update to authenticated using (public.is_fate_found_admin() and user_id = (select auth.uid()))
  with check (public.is_fate_found_admin() and user_id = (select auth.uid()));
grant select, insert, update on public.team_member_profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('team-avatars','team-avatars',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=5242880,
  allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Admins can view team avatar files" on storage.objects;
create policy "Admins can view team avatar files" on storage.objects
  for select to authenticated using (bucket_id='team-avatars' and public.is_fate_found_admin());
drop policy if exists "Admins can upload own team avatar" on storage.objects;
create policy "Admins can upload own team avatar" on storage.objects
  for insert to authenticated with check (
    bucket_id='team-avatars' and public.is_fate_found_admin()
    and (storage.foldername(name))[1]=(select auth.uid())::text
  );
drop policy if exists "Admins can update own team avatar" on storage.objects;
create policy "Admins can update own team avatar" on storage.objects
  for update to authenticated using (
    bucket_id='team-avatars' and public.is_fate_found_admin()
    and (storage.foldername(name))[1]=(select auth.uid())::text
  ) with check (
    bucket_id='team-avatars' and public.is_fate_found_admin()
    and (storage.foldername(name))[1]=(select auth.uid())::text
  );
drop policy if exists "Admins can delete own team avatar" on storage.objects;
create policy "Admins can delete own team avatar" on storage.objects
  for delete to authenticated using (
    bucket_id='team-avatars' and public.is_fate_found_admin()
    and (storage.foldername(name))[1]=(select auth.uid())::text
  );

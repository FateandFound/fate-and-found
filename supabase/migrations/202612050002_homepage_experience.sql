-- Fate & Found homepage experience controls
create table if not exists public.site_experience_settings (
 id integer primary key default 1 check (id=1), theme text not null default 'rose' check (theme in ('rose','ivory','midnight')),
 sparkles_enabled boolean not null default true, music_enabled boolean not null default false,
 youtube_playlist_url text not null default '', updated_at timestamptz not null default now()
);
insert into public.site_experience_settings(id) values(1) on conflict(id) do nothing;
alter table public.site_experience_settings enable row level security;
create policy "Public read site experience settings" on public.site_experience_settings for select to anon,authenticated using (true);
create policy "Admins update site experience settings" on public.site_experience_settings for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
grant select on public.site_experience_settings to anon;
grant all privileges on public.site_experience_settings to authenticated;
create table if not exists public.homepage_videos (
 id uuid primary key default gen_random_uuid(), title text not null, caption text, video_url text not null,
 video_type text not null default 'youtube' check(video_type in ('youtube','file')), is_published boolean not null default false,
 display_order integer not null default 0, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.homepage_videos enable row level security;
create policy "Public read published homepage videos" on public.homepage_videos for select to anon,authenticated using (is_published=true);
create policy "Admins manage homepage videos" on public.homepage_videos for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
grant select on public.homepage_videos to anon;
grant all privileges on public.homepage_videos to authenticated;

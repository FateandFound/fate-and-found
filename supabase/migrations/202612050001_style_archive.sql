create table if not exists public.style_models (
 id uuid primary key default gen_random_uuid(), display_name text not null, bio text, profile_image text,
 height_cm numeric, clothing_size text, top_size text, bottom_size text, shoe_size text,
 bust_chest_cm numeric, waist_cm numeric, hips_cm numeric, other_measurements text,
 is_active boolean not null default true, show_public_profile boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.style_looks (
 id uuid primary key default gen_random_uuid(), title text not null, caption text, description text,
 stylist_name text, model_id uuid references public.style_models(id) on delete set null, model_credit text,
 collection_name text, campaign_name text, tags text[] not null default '{}', media jsonb not null default '[]'::jsonb,
 product_ids uuid[] not null default '{}', is_featured boolean not null default false,
 is_published boolean not null default false, display_order integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.style_models enable row level security;
alter table public.style_looks enable row level security;
create policy "Admins manage style models" on public.style_models for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
create policy "Public read opted-in model profiles" on public.style_models for select to anon,authenticated using (show_public_profile=true);
create policy "Admins manage style looks" on public.style_looks for all to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
create policy "Public read published style looks" on public.style_looks for select to anon,authenticated using (is_published=true);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('style-archive','style-archive',true,52428800,array['image/jpeg','image/png','image/webp','video/mp4','video/webm']) on conflict(id) do update set public=true,file_size_limit=52428800,allowed_mime_types=excluded.allowed_mime_types;
create policy "Admins upload style archive media" on storage.objects for insert to authenticated with check(bucket_id='style-archive' and public.is_fate_found_admin());
create policy "Admins update style archive media" on storage.objects for update to authenticated using(bucket_id='style-archive' and public.is_fate_found_admin()) with check(bucket_id='style-archive' and public.is_fate_found_admin());
create policy "Admins delete style archive media" on storage.objects for delete to authenticated using(bucket_id='style-archive' and public.is_fate_found_admin());
create policy "Public view style archive media" on storage.objects for select to anon,authenticated using(bucket_id='style-archive');
create index if not exists style_looks_public_order_idx on public.style_looks(is_published,is_featured desc,display_order,created_at desc);

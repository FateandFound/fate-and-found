create table if not exists public.founder_story (
  id integer primary key default 1 check (id = 1),
  content jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
alter table public.founder_story enable row level security;
drop policy if exists "Public can read published founder story" on public.founder_story;
create policy "Public can read published founder story" on public.founder_story
  for select to anon, authenticated using (is_published = true or public.is_fate_found_admin());
drop policy if exists "Admins manage founder story" on public.founder_story;
create policy "Admins manage founder story" on public.founder_story
  for all to authenticated using (public.is_fate_found_admin())
  with check (public.is_fate_found_admin());
insert into public.founder_story (id, content, is_published)
values (1, '{
  "founder_name":"","founder_title":"Founder & Owner of Fate & Found","founder_photo":"","intro":"",
  "sections":[
    {"id":"our-story","title":"OUR STORY","body":"","hint":"Introduce Fate & Found. Explain what the business does, what makes it different and what you want customers to know."},
    {"id":"meet-the-founder","title":"MEET THE FOUNDER","body":"","hint":"Share your name, role and a little about yourself. Include what you enjoy and what you bring to the business."},
    {"id":"how-it-started","title":"HOW IT STARTED","body":"","hint":"Describe the idea or moment that inspired you to start Fate & Found. What was missing, and what made you want to create it?"},
    {"id":"our-mission","title":"OUR MISSION","body":"","hint":"Explain the purpose of Fate & Found and the difference you hope to make for customers, clothing and the community."},
    {"id":"our-values","title":"OUR VALUES","body":"","hint":"Describe the principles that guide the business, such as thoughtful shopping, affordability, individuality, quality and giving clothing another life."},
    {"id":"our-vision","title":"OUR VISION","body":"","hint":"Describe what you hope Fate & Found will become and what you would love it to achieve in the future."},
    {"id":"founder-message","title":"A MESSAGE FROM THE FOUNDER","body":"","hint":"Write directly to customers. Thank them for being here and share what their support means to you."}
  ]
}'::jsonb, false)
on conflict (id) do nothing;
grant select on public.founder_story to anon, authenticated;
grant insert, update, delete on public.founder_story to authenticated;

-- Public founder portraits are stored separately from product inventory.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('founder-photos', 'founder-photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
drop policy if exists "Admins upload founder photos" on storage.objects;
create policy "Admins upload founder photos" on storage.objects for insert to authenticated
with check (bucket_id = 'founder-photos' and public.is_fate_found_admin());
drop policy if exists "Admins update founder photos" on storage.objects;
create policy "Admins update founder photos" on storage.objects for update to authenticated
using (bucket_id = 'founder-photos' and public.is_fate_found_admin())
with check (bucket_id = 'founder-photos' and public.is_fate_found_admin());
drop policy if exists "Admins delete founder photos" on storage.objects;
create policy "Admins delete founder photos" on storage.objects for delete to authenticated
using (bucket_id = 'founder-photos' and public.is_fate_found_admin());

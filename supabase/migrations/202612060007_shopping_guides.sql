-- Editable public shopping guides, managed by authorised Fate & Found admins.
create table if not exists public.shop_guides (
 id integer primary key check (id=1),
 size_guide text not null,
 condition_new text not null,
 condition_excellent text not null,
 condition_very_good text not null,
 condition_good text not null,
 condition_fair text not null,
 updated_at timestamptz not null default now()
);
insert into public.shop_guides(id,size_guide,condition_new,condition_excellent,condition_very_good,condition_good,condition_fair)
values(1,
"Our pieces come from different brands and eras, so the size on the label is a guide rather than a guarantee. Compare the labelled size with a similar garment you already own. When measurements are provided, lay the garment flat and measure across the garment; double the width for an approximate body circumference only when appropriate. Bust: measure around the fullest part. Waist: measure around the natural waist. Hips: measure around the fullest part. Length: measure from the highest shoulder point to the hem. Allow for small measurement variations.",
"Unused and unworn, with original tags where available. Any packaging or tags included will be noted in the listing.",
"Pre-loved and in excellent shape, with little to no visible wear. No noticeable flaws unless specifically noted.",
"Gently worn and very well cared for. Minor signs of wear may be present and will be described in the listing.",
"Previously worn with visible, ordinary signs of use. Any marks, pilling, fading or other wear will be described and photographed where possible.",
"More noticeable wear or flaws. The listing will explain and photograph known marks, damage, repairs or other imperfections before purchase.")
on conflict(id) do nothing;
alter table public.shop_guides enable row level security;
drop policy if exists "Public can read shopping guides" on public.shop_guides;
create policy "Public can read shopping guides" on public.shop_guides for select to anon,authenticated using (true);
drop policy if exists "Admins can update shopping guides" on public.shop_guides;
create policy "Admins can update shopping guides" on public.shop_guides for update to authenticated using (public.is_fate_found_admin()) with check (public.is_fate_found_admin());
revoke all on public.shop_guides from public;
grant select on public.shop_guides to anon,authenticated;
grant update on public.shop_guides to authenticated;
grant all on public.shop_guides to service_role;

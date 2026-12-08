-- Ensure the product-images bucket permits WebP uploads while preserving any existing MIME allowlist.
-- A NULL allowlist means all MIME types are already permitted, so leave it unrestricted.
update storage.buckets
set allowed_mime_types = case
  when allowed_mime_types is null then null
  else array(
    select distinct mime_type
    from unnest(allowed_mime_types || array['image/webp']::text[]) as mime_type
  )
end
where id = 'product-images';

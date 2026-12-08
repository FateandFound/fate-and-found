-- Explicitly allow the image formats accepted by the product uploader.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp']::text[]
where id = 'product-images';

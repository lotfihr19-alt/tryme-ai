-- Storage buckets. Both are private and written only by the server (service role).
--   tryon-inputs/{merchant_id}/{tryon_session_id}/{uuid}.{ext}   shopper photos, deleted after retention
--   tryon-results/{merchant_id}/{job_id}/{index}.{ext}            served by short-lived signed URLs only
-- There is no product-images bucket: product images stay on the merchant's own website/CDN.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('tryon-inputs', 'tryon-inputs', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('tryon-results', 'tryon-results', false, 20971520, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
-- No client policies: anon and authenticated users cannot read or write these buckets.

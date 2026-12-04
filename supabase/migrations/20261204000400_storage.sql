-- Storage buckets and policies. Object paths start with the owning store id or user id.
--   product-images/{store_id}/{product_id}/{file}  public read (catalogue images), owner write
--   customer-photos/{user_id}/{file}               private; anonymous uploads go through the server
--   tryon-results/{store_id}/{job_id}/{file}       private; served by short-lived signed URLs only

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images', 'product-images', true, 10485760, array['image/jpeg','image/png','image/webp']),
  ('customer-photos', 'customer-photos', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('tryon-results', 'tryon-results', false, 20971520, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "product images: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.owns_store(((storage.foldername(name))[1])::uuid));
create policy "product images: owner update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.owns_store(((storage.foldername(name))[1])::uuid));
create policy "product images: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.owns_store(((storage.foldername(name))[1])::uuid));

create policy "customer photos: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "customer photos: owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "customer photos: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'customer-photos' and (storage.foldername(name))[1] = auth.uid()::text);
-- tryon-results: no client policies; the server creates signed URLs with the service role.

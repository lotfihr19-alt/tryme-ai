-- Row Level Security. Default deny on every table; grants below are the only paths.
-- Writes to jobs, results, wallets, transactions, subscriptions and orders happen
-- server-side with the service role (which bypasses RLS) or via SECURITY DEFINER functions.

do $$
declare t text;
begin
  foreach t in array array['profiles','plans','stores','categories','products','product_images','product_variants',
    'customer_photos','tryon_jobs','tryon_results','subscriptions','credit_wallets','credit_transactions','orders',
    'integrations','notifications','provider_configs','support_tickets','admin_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    -- super admins can read everything
    execute format('create policy %I on public.%I for select to authenticated using (public.is_super_admin())', t || '_admin_read', t);
  end loop;
end $$;

-- profiles
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_self_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_admin_update on public.profiles for update to authenticated using (public.is_super_admin());

-- plans: public price list
create policy plans_public_read on public.plans for select to anon, authenticated using (is_active);
create policy plans_admin_write on public.plans for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- stores: owner only (public pages use public_product()).
create policy stores_owner_read on public.stores for select to authenticated using (owner_id = auth.uid());
create policy stores_owner_update on public.stores for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy stores_admin_update on public.stores for update to authenticated using (public.is_super_admin());

-- categories: platform defaults readable by all signed-in users; store categories by owner
create policy categories_read on public.categories for select to authenticated using (store_id is null or public.owns_store(store_id));
create policy categories_owner_write on public.categories for all to authenticated
  using (store_id is not null and public.owns_store(store_id)) with check (store_id is not null and public.owns_store(store_id));

-- products, images, variants: owner full access; anon/customers read active products of non-suspended stores
create policy products_owner_all on public.products for all to authenticated using (public.owns_store(store_id)) with check (public.owns_store(store_id));
create policy products_public_read on public.products for select to anon, authenticated
  using (status = 'active' and public.store_is_live(store_id));

create policy product_images_owner_all on public.product_images for all to authenticated using (public.owns_store(store_id)) with check (public.owns_store(store_id));
create policy product_images_public_read on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));

create policy product_variants_owner_all on public.product_variants for all to authenticated using (public.owns_store(store_id)) with check (public.owns_store(store_id));
create policy product_variants_public_read on public.product_variants for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'active'));

-- extra guard: an image/variant must belong to a product of the same store
create or replace function public.guard_same_store() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.products where id = new.product_id and store_id = new.store_id) then
    raise exception 'product does not belong to store' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger product_images_same_store before insert or update on public.product_images for each row execute function public.guard_same_store();
create trigger product_variants_same_store before insert or update on public.product_variants for each row execute function public.guard_same_store();

-- customer photos: only the signed-in owner. Merchants never see customer photos.
create policy customer_photos_owner_read on public.customer_photos for select to authenticated using (owner_id = auth.uid());
create policy customer_photos_owner_insert on public.customer_photos for insert to authenticated with check (owner_id = auth.uid() and anon_session_id is null);
create policy customer_photos_owner_delete on public.customer_photos for delete to authenticated using (owner_id = auth.uid());

-- try-on jobs: merchant sees their store's jobs (metadata only), customer sees their own
create policy tryon_jobs_owner_read on public.tryon_jobs for select to authenticated using (public.owns_store(store_id));
create policy tryon_jobs_customer_read on public.tryon_jobs for select to authenticated using (customer_id = auth.uid());

-- results: the customer who made them. Merchants see counts via store_overview().
create policy tryon_results_customer_read on public.tryon_results for select to authenticated
  using (exists (select 1 from public.tryon_jobs j where j.id = job_id and j.customer_id = auth.uid()));
create policy tryon_results_customer_delete on public.tryon_results for delete to authenticated
  using (exists (select 1 from public.tryon_jobs j where j.id = job_id and j.customer_id = auth.uid()));

-- billing: owner read-only
create policy subscriptions_owner_read on public.subscriptions for select to authenticated using (public.owns_store(store_id));
create policy credit_wallets_owner_read on public.credit_wallets for select to authenticated using (public.owns_store(store_id));
create policy credit_tx_owner_read on public.credit_transactions for select to authenticated using (public.owns_store(store_id));
create policy orders_owner_read on public.orders for select to authenticated using (public.owns_store(store_id));

-- integrations: owner manages (key hashes are written server-side)
create policy integrations_owner_all on public.integrations for all to authenticated using (public.owns_store(store_id)) with check (public.owns_store(store_id));

-- notifications: own
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- provider configs: admin only
create policy provider_configs_admin_write on public.provider_configs for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- support tickets: own
create policy support_own_read on public.support_tickets for select to authenticated using (user_id = auth.uid());
create policy support_own_insert on public.support_tickets for insert to authenticated with check (user_id = auth.uid());
create policy support_admin_update on public.support_tickets for update to authenticated using (public.is_super_admin());

-- admin_logs: read covered by *_admin_read; inserts only via service role / definer functions.

-- Table privileges (RLS still applies on top).
grant usage on schema public to anon, authenticated;
grant select on public.plans, public.products, public.product_images, public.product_variants to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.tryon_jobs, public.tryon_results, public.credit_wallets, public.credit_transactions,
  public.subscriptions, public.orders, public.admin_logs from authenticated;
grant delete on public.tryon_results to authenticated;

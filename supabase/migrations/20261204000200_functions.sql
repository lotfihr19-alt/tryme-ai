-- Helper functions, sign-up trigger and the atomic credit ledger.

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'super_admin');
$$;

create or replace function public.owns_store(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.stores where id = p_store and owner_id = auth.uid());
$$;

create or replace function public.store_is_live(p_store uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.stores where id = p_store and not is_suspended);
$$;

create or replace function public.slugify(p text) returns text
language sql immutable as $$
  select trim(both '-' from regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '-', 'g'));
$$;

-- Creates the profile on sign-up. Role comes from sign-up metadata but can only be
-- 'merchant' or 'customer'; super_admin is granted manually (see docs/SETUP.md).
-- Merchants get a store, a 14-day Starter trial and a wallet with trial credits.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role public.user_role := case when new.raw_user_meta_data ->> 'role' = 'merchant' then 'merchant' else 'customer' end;
  v_store uuid;
  v_slug text;
  v_wallet uuid;
  v_trial integer := 20;
begin
  insert into public.profiles (id, role, full_name)
  values (new.id, v_role, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));

  if v_role = 'merchant' then
    v_slug := left(nullif(public.slugify(new.raw_user_meta_data ->> 'store_name'), ''), 40);
    v_slug := coalesce(v_slug, 'store') || '-' || substr(replace(new.id::text, '-', ''), 1, 6);
    insert into public.stores (owner_id, name, slug)
    values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'store_name'), 80), ''), 'My store'), v_slug)
    returning id into v_store;

    insert into public.subscriptions (store_id, plan_id, status) values (v_store, 'starter', 'trialing');
    insert into public.credit_wallets (store_id, balance) values (v_store, v_trial) returning id into v_wallet;
    insert into public.credit_transactions (wallet_id, store_id, type, amount, balance_after, reserved_after, note)
    values (v_wallet, v_store, 'grant', v_trial, v_trial, 0, 'Trial credits');
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Users may edit their own profile but never their role (only super admins can).
-- Not SECURITY DEFINER on purpose: current_user must be the caller.
create or replace function public.guard_profile_role() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.role is distinct from old.role and current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    raise exception 'Only an administrator can change roles' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profiles_guard_role before update on public.profiles
for each row execute function public.guard_profile_role();

-- Store owners cannot un-suspend themselves.
-- Not SECURITY DEFINER on purpose: current_user must be the caller.
create or replace function public.guard_store_admin_fields() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.is_suspended is distinct from old.is_suspended or new.owner_id is distinct from old.owner_id)
     and current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger stores_guard_admin before update on public.stores
for each row execute function public.guard_store_admin_fields();

-- Credit ledger ------------------------------------------------------------------
-- reserve on job start, then exactly one settle: consume on success, release on failure.

create or replace function public.reserve_credits(p_store uuid, p_job uuid, p_amount integer) returns integer
language plpgsql security definer set search_path = public as $$
declare w public.credit_wallets;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select * into w from public.credit_wallets where store_id = p_store for update;
  if not found then raise exception 'wallet not found' using errcode = 'P0002'; end if;
  if w.balance - w.reserved < p_amount then
    raise exception 'Not enough credits' using errcode = 'P0001', hint = 'insufficient_credits';
  end if;
  update public.credit_wallets set reserved = reserved + p_amount, updated_at = now() where id = w.id;
  update public.tryon_jobs set credits_reserved = p_amount where id = p_job and store_id = p_store;
  insert into public.credit_transactions (wallet_id, store_id, type, amount, balance_after, reserved_after, job_id)
  values (w.id, p_store, 'reserve', p_amount, w.balance, w.reserved + p_amount, p_job);
  return w.balance - w.reserved - p_amount;
end $$;

create or replace function public.settle_credits(p_job uuid, p_outcome text) returns void
language plpgsql security definer set search_path = public as $$
declare j public.tryon_jobs; w public.credit_wallets;
begin
  if p_outcome not in ('consume', 'release') then raise exception 'bad outcome'; end if;
  select * into j from public.tryon_jobs where id = p_job for update;
  if not found or j.credits_reserved = 0 then return; end if;  -- nothing reserved or already settled
  select * into w from public.credit_wallets where store_id = j.store_id for update;
  if p_outcome = 'consume' then
    update public.credit_wallets
      set balance = balance - j.credits_reserved, reserved = reserved - j.credits_reserved,
          lifetime_consumed = lifetime_consumed + j.credits_reserved, updated_at = now()
      where id = w.id;
    update public.tryon_jobs set credits_charged = j.credits_reserved, credits_reserved = 0 where id = j.id;
    insert into public.credit_transactions (wallet_id, store_id, type, amount, balance_after, reserved_after, job_id)
    values (w.id, j.store_id, 'consume', -j.credits_reserved, w.balance - j.credits_reserved, w.reserved - j.credits_reserved, j.id);
  else
    update public.credit_wallets set reserved = reserved - j.credits_reserved, updated_at = now() where id = w.id;
    update public.tryon_jobs set credits_reserved = 0 where id = j.id;
    insert into public.credit_transactions (wallet_id, store_id, type, amount, balance_after, reserved_after, job_id)
    values (w.id, j.store_id, 'release', j.credits_reserved, w.balance, w.reserved - j.credits_reserved, j.id);
  end if;
end $$;

create or replace function public.admin_adjust_credits(p_store uuid, p_delta integer, p_note text) returns integer
language plpgsql security definer set search_path = public as $$
declare w public.credit_wallets;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_delta = 0 or coalesce(trim(p_note), '') = '' then raise exception 'delta and note are required'; end if;
  select * into w from public.credit_wallets where store_id = p_store for update;
  if w.balance + p_delta < w.reserved then raise exception 'balance would drop below reserved credits'; end if;
  update public.credit_wallets set balance = balance + p_delta, updated_at = now() where id = w.id;
  insert into public.credit_transactions (wallet_id, store_id, type, amount, balance_after, reserved_after, note, created_by)
  values (w.id, p_store, 'admin_adjustment', p_delta, w.balance + p_delta, w.reserved, p_note, auth.uid());
  insert into public.admin_logs (actor_id, action, target_table, target_id, details)
  values (auth.uid(), 'credits.adjust', 'credit_wallets', w.id::text, jsonb_build_object('delta', p_delta, 'note', p_note));
  return w.balance + p_delta;
end $$;

-- Merchant dashboard numbers in one round trip (RLS-safe: checks ownership).
create or replace function public.store_overview(p_store uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not (public.owns_store(p_store) or public.is_super_admin()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'total_products', (select count(*) from products where store_id = p_store and status <> 'archived'),
    'active_products', (select count(*) from products where store_id = p_store and status = 'active'),
    'tryon_sessions', (select count(*) from tryon_jobs where store_id = p_store),
    'successful_generations', (select count(*) from tryon_jobs where store_id = p_store and status = 'succeeded'),
    'failed_generations', (select count(*) from tryon_jobs where store_id = p_store and status = 'failed'),
    'credits_consumed', (select coalesce(lifetime_consumed, 0) from credit_wallets where store_id = p_store),
    'credits_available', (select coalesce(balance - reserved, 0) from credit_wallets where store_id = p_store),
    'unique_customers_30d', (select count(distinct coalesce(customer_id::text, anon_session_id)) from tryon_jobs
                              where store_id = p_store and created_at > now() - interval '30 days'),
    'daily_sessions_14d', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', c) order by d), '[]'::jsonb) from (
        select gs as d, (select count(*) from tryon_jobs where store_id = p_store and created_at::date = gs::date) as c
        from generate_series(current_date - 13, current_date, interval '1 day') gs) x)
  ) into r;
  return r;
end $$;

-- Public product lookup for share links (no store internals exposed).
create or replace function public.public_product(p_share_token text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.name, 'description', p.description, 'price', p.price, 'currency', p.currency,
    'category', p.category, 'external_url', p.external_url,
    'store', jsonb_build_object('name', s.name, 'slug', s.slug, 'logo_path', s.logo_path),
    'images', coalesce((select jsonb_agg(i.storage_path order by i.is_primary desc, i.position) from product_images i where i.product_id = p.id), '[]'::jsonb),
    'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'color', v.color, 'color_hex', v.color_hex, 'size', v.size, 'in_stock', v.stock > 0)) from product_variants v where v.product_id = p.id), '[]'::jsonb))
  from products p join stores s on s.id = p.store_id
  where p.share_token = p_share_token and p.status = 'active' and p.tryon_enabled and not s.is_suspended;
$$;

-- Execution rights: ledger functions are server-only.
revoke all on function public.reserve_credits(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.settle_credits(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, uuid, integer) to service_role;
grant execute on function public.settle_credits(uuid, text) to service_role;
revoke all on function public.admin_adjust_credits(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text) to authenticated;
revoke all on function public.store_overview(uuid) from public, anon;
grant execute on function public.store_overview(uuid) to authenticated;
grant execute on function public.public_product(text) to anon, authenticated;
grant execute on function public.store_is_live(uuid) to anon, authenticated;

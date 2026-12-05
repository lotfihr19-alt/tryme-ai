-- Helper functions, sign-up trigger, integration guards, credit ledger, dashboard queries.

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.users where id = auth.uid() and role = 'super_admin');
$$;

create or replace function public.owns_merchant(p_merchant uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.merchant_accounts where id = p_merchant and owner_id = auth.uid());
$$;

-- Sign-up creates the user row, a merchant account, a 14-day Starter trial and trial credits.
-- Sign-up can never grant super_admin (granted manually, see docs/SETUP.md).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_merchant uuid;
  v_balance uuid;
  v_trial integer := 20;
begin
  insert into public.users (id, role, full_name)
  values (new.id, 'merchant', left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));

  insert into public.merchant_accounts (owner_id, company_name, billing_email)
  values (new.id,
          coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'company_name'), 80), ''), 'My company'),
          new.email)
  returning id into v_merchant;

  insert into public.subscriptions (merchant_id, plan_id, status) values (v_merchant, 'starter', 'trialing');
  insert into public.credit_balances (merchant_id, balance) values (v_merchant, v_trial) returning id into v_balance;
  insert into public.credit_transactions (balance_id, merchant_id, type, amount, balance_after, reserved_after, note)
  values (v_balance, v_merchant, 'grant', v_trial, v_trial, 0, 'Trial credits');
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Not SECURITY DEFINER on purpose: current_user must be the caller.
create or replace function public.guard_user_role() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if new.role is distinct from old.role and current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    raise exception 'Only an administrator can change roles' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger users_guard_role before update on public.users
for each row execute function public.guard_user_role();

create or replace function public.guard_merchant_admin_fields() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if (new.is_suspended is distinct from old.is_suspended or new.owner_id is distinct from old.owner_id)
     and current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger merchant_accounts_guard_admin before update on public.merchant_accounts
for each row execute function public.guard_merchant_admin_fields();

-- Merchants cannot mark their own domains as verified, or change the public key, from the client.
-- Verification and key rotation run on the server with the service role.
create or replace function public.guard_domain_server_fields() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    if tg_op = 'INSERT' then
      new.verified_at := null;
      new.verification_method := null;
      new.verification_token := encode(gen_random_bytes(16), 'hex');
    elsif new.verified_at is distinct from old.verified_at
       or new.verification_method is distinct from old.verification_method
       or new.verification_token is distinct from old.verification_token
       or new.hostname is distinct from old.hostname then
      raise exception 'Domain verification runs on the server' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger integration_domains_guard before insert or update on public.integration_domains
for each row execute function public.guard_domain_server_fields();

create or replace function public.guard_integration_server_fields() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_super_admin() then
    if tg_op = 'INSERT' then
      new.public_site_key := public.gen_site_key();
      new.installed_at := null;
      new.last_seen_at := null;
    elsif new.public_site_key is distinct from old.public_site_key
       or new.installed_at is distinct from old.installed_at
       or new.last_seen_at is distinct from old.last_seen_at then
      raise exception 'These fields are managed by TRYON AI' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger website_integrations_guard before insert or update on public.website_integrations
for each row execute function public.guard_integration_server_fields();

-- Child rows must belong to the same merchant as their integration.
create or replace function public.guard_same_merchant() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from public.website_integrations where id = new.integration_id and merchant_id = new.merchant_id) then
    raise exception 'integration does not belong to merchant' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['integration_domains','integration_settings','integration_api_keys',
                           'product_context_sessions','tryon_sessions','tryon_jobs']
  loop
    execute format('create trigger %I_same_merchant before insert or update on public.%I for each row execute function public.guard_same_merchant()', t, t);
  end loop;
end $$;

-- Every integration gets default settings, with the merchant's plan limits.
create or replace function public.create_integration_settings() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  insert into public.integration_settings (integration_id, merchant_id) values (new.id, new.merchant_id)
  on conflict (integration_id) do nothing;
  return new;
end $$;
create trigger website_integrations_settings after insert on public.website_integrations
for each row execute function public.create_integration_settings();

-- Plan limit on number of website integrations.
create or replace function public.enforce_integration_limit() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_max integer;
begin
  select coalesce(p.max_integrations, 1) into v_max
  from public.subscriptions s join public.plans p on p.id = s.plan_id
  where s.merchant_id = new.merchant_id and s.status <> 'canceled';
  if (select count(*) from public.website_integrations where merchant_id = new.merchant_id) >= coalesce(v_max, 1) then
    raise exception 'Your plan allows % website integration(s). Upgrade to add more.', coalesce(v_max, 1)
      using errcode = 'P0001', hint = 'integration_limit';
  end if;
  return new;
end $$;
create trigger website_integrations_limit before insert on public.website_integrations
for each row execute function public.enforce_integration_limit();

-- Credit ledger ---------------------------------------------------------------------------
-- reserve on job start, then exactly one settle: consume on success, release on failure.

create or replace function public.reserve_credits(p_merchant uuid, p_job uuid, p_amount integer) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare b public.credit_balances;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  select * into b from public.credit_balances where merchant_id = p_merchant for update;
  if not found then raise exception 'credit balance not found' using errcode = 'P0002'; end if;
  if b.balance - b.reserved < p_amount then
    raise exception 'Not enough credits' using errcode = 'P0001', hint = 'insufficient_credits';
  end if;
  update public.credit_balances set reserved = reserved + p_amount, updated_at = now() where id = b.id;
  update public.tryon_jobs set credits_reserved = p_amount where id = p_job and merchant_id = p_merchant;
  insert into public.credit_transactions (balance_id, merchant_id, type, amount, balance_after, reserved_after, job_id)
  values (b.id, p_merchant, 'reserve', p_amount, b.balance, b.reserved + p_amount, p_job);
  return b.balance - b.reserved - p_amount;
end $$;

create or replace function public.settle_credits(p_job uuid, p_outcome text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare j public.tryon_jobs; b public.credit_balances;
begin
  if p_outcome not in ('consume', 'release') then raise exception 'bad outcome'; end if;
  select * into j from public.tryon_jobs where id = p_job for update;
  if not found or j.credits_reserved = 0 then return; end if;  -- nothing reserved or already settled
  select * into b from public.credit_balances where merchant_id = j.merchant_id for update;
  if p_outcome = 'consume' then
    update public.credit_balances
      set balance = balance - j.credits_reserved, reserved = reserved - j.credits_reserved,
          lifetime_consumed = lifetime_consumed + j.credits_reserved, updated_at = now()
      where id = b.id;
    update public.tryon_jobs set credits_charged = j.credits_reserved, credits_reserved = 0 where id = j.id;
    insert into public.credit_transactions (balance_id, merchant_id, type, amount, balance_after, reserved_after, job_id)
    values (b.id, j.merchant_id, 'consume', -j.credits_reserved, b.balance - j.credits_reserved, b.reserved - j.credits_reserved, j.id);
    insert into public.usage_logs (merchant_id, integration_id, kind, quantity, credits, job_id)
    values (j.merchant_id, j.integration_id, 'photo_tryon', 1, j.credits_reserved, j.id);
  else
    update public.credit_balances set reserved = reserved - j.credits_reserved, updated_at = now() where id = b.id;
    update public.tryon_jobs set credits_reserved = 0 where id = j.id;
    insert into public.credit_transactions (balance_id, merchant_id, type, amount, balance_after, reserved_after, job_id)
    values (b.id, j.merchant_id, 'release', j.credits_reserved, b.balance, b.reserved - j.credits_reserved, j.id);
  end if;
end $$;

create or replace function public.admin_adjust_credits(p_merchant uuid, p_delta integer, p_note text) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare b public.credit_balances;
begin
  if not public.is_super_admin() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_delta = 0 or coalesce(trim(p_note), '') = '' then raise exception 'delta and note are required'; end if;
  select * into b from public.credit_balances where merchant_id = p_merchant for update;
  if b.balance + p_delta < b.reserved then raise exception 'balance would drop below reserved credits'; end if;
  update public.credit_balances set balance = balance + p_delta, updated_at = now() where id = b.id;
  insert into public.credit_transactions (balance_id, merchant_id, type, amount, balance_after, reserved_after, note, created_by)
  values (b.id, p_merchant, 'admin_adjustment', p_delta, b.balance + p_delta, b.reserved, p_note, auth.uid());
  insert into public.audit_logs (actor_id, merchant_id, action, target_table, target_id, details)
  values (auth.uid(), p_merchant, 'credits.adjust', 'credit_balances', b.id::text, jsonb_build_object('delta', p_delta, 'note', p_note));
  return b.balance + p_delta;
end $$;

-- Dashboard numbers in one round trip (checks ownership).
create or replace function public.merchant_overview(p_merchant uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare r jsonb;
begin
  if not (public.owns_merchant(p_merchant) or public.is_super_admin()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'integrations', (select count(*) from website_integrations where merchant_id = p_merchant),
    'active_integrations', (select count(*) from website_integrations where merchant_id = p_merchant and status = 'active'),
    'verified_domains', (select count(*) from integration_domains where merchant_id = p_merchant and verified_at is not null),
    'installed', (select count(*) > 0 from website_integrations where merchant_id = p_merchant and last_seen_at is not null),
    'tryon_sessions_30d', (select count(*) from tryon_sessions where merchant_id = p_merchant and created_at > now() - interval '30 days'),
    'successful_30d', (select count(*) from tryon_jobs where merchant_id = p_merchant and status = 'succeeded' and created_at > now() - interval '30 days'),
    'failed_30d', (select count(*) from tryon_jobs where merchant_id = p_merchant and status = 'failed' and created_at > now() - interval '30 days'),
    'tryons_all_time', (select count(*) from tryon_jobs where merchant_id = p_merchant and status = 'succeeded'),
    'credits_consumed', (select coalesce(lifetime_consumed, 0) from credit_balances where merchant_id = p_merchant),
    'credits_available', (select coalesce(balance - reserved, 0) from credit_balances where merchant_id = p_merchant),
    'unique_shoppers_30d', (select count(distinct visitor_id) from tryon_sessions where merchant_id = p_merchant and created_at > now() - interval '30 days'),
    'daily_tryons_14d', (select coalesce(jsonb_agg(jsonb_build_object('day', d::date, 'count', c) order by d), '[]'::jsonb) from (
        select gs as d, (select count(*) from tryon_jobs where merchant_id = p_merchant and status = 'succeeded' and created_at::date = gs::date) as c
        from generate_series(current_date - 13, current_date, interval '1 day') gs) x)
  ) into r;
  return r;
end $$;

-- Funnel + top products for the analytics page.
create or replace function public.merchant_analytics(p_merchant uuid, p_integration uuid, p_days integer) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare r jsonb; v_since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365)));
begin
  if not (public.owns_merchant(p_merchant) or public.is_super_admin()) then raise exception 'Not allowed' using errcode = '42501'; end if;
  select jsonb_build_object(
    'funnel', (select coalesce(jsonb_object_agg(event, n), '{}'::jsonb) from (
        select event, count(*) as n from analytics_events
        where merchant_id = p_merchant and created_at > v_since and (p_integration is null or integration_id = p_integration)
        group by event) e),
    'top_products', (select coalesce(jsonb_agg(t order by t.tryons desc), '[]'::jsonb) from (
        select product_name as name, count(*) filter (where status = 'succeeded') as tryons, count(*) as attempts
        from tryon_jobs where merchant_id = p_merchant and created_at > v_since and (p_integration is null or integration_id = p_integration)
        group by product_name order by 2 desc limit 10) t),
    'by_integration', (select coalesce(jsonb_agg(t), '[]'::jsonb) from (
        select w.id, w.name, count(j.id) filter (where j.status = 'succeeded') as tryons
        from website_integrations w left join tryon_jobs j on j.integration_id = w.id and j.created_at > v_since
        where w.merchant_id = p_merchant group by w.id, w.name order by w.name) t),
    'live_ar_sessions', (select count(*) from tryon_sessions where merchant_id = p_merchant and mode = 'live_ar' and created_at > v_since
        and (p_integration is null or integration_id = p_integration))
  ) into r;
  return r;
end $$;

-- Retention: removes expired product contexts and result rows. Storage objects are removed
-- by the cleanup route (apps/web/src/app/api/cron/cleanup) before calling this.
create or replace function public.purge_expired() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a integer; b integer;
begin
  delete from public.tryon_results where expires_at < now(); get diagnostics a = row_count;
  delete from public.product_context_sessions where expires_at < now(); get diagnostics b = row_count;
  update public.tryon_jobs set person_image_path = null
    where person_image_path is not null and created_at < now() - interval '30 days';
  update public.tryon_sessions set status = 'abandoned', ended_at = now()
    where status = 'open' and started_at < now() - interval '2 hours';
  return jsonb_build_object('results', a, 'product_contexts', b);
end $$;

-- Execution rights.
revoke all on function public.reserve_credits(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.settle_credits(uuid, text) from public, anon, authenticated;
revoke all on function public.purge_expired() from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, uuid, integer) to service_role;
grant execute on function public.settle_credits(uuid, text) to service_role;
grant execute on function public.purge_expired() to service_role;
revoke all on function public.admin_adjust_credits(uuid, integer, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text) to authenticated;
revoke all on function public.merchant_overview(uuid) from public, anon;
grant execute on function public.merchant_overview(uuid) to authenticated;
revoke all on function public.merchant_analytics(uuid, uuid, integer) from public, anon;
grant execute on function public.merchant_analytics(uuid, uuid, integer) to authenticated;

-- Row Level Security. Default deny on every table; policies below are the only paths.
-- The public widget API never talks to Postgres as `anon`: it runs on the server with the
-- service role after validating the site key, the request origin and the domain list.

do $$
declare t text;
begin
  foreach t in array array['users','plans','merchant_accounts','website_integrations','integration_domains',
    'integration_settings','integration_api_keys','product_context_sessions','tryon_sessions','tryon_jobs',
    'tryon_results','ai_providers','subscriptions','credit_balances','credit_transactions','usage_logs',
    'analytics_events','webhook_events','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_super_admin())', t || '_admin_read', t);
  end loop;
end $$;

-- users
create policy users_self_read on public.users for select to authenticated using (id = auth.uid());
create policy users_self_update on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy users_admin_update on public.users for update to authenticated using (public.is_super_admin());

-- plans: public price list
create policy plans_public_read on public.plans for select to anon, authenticated using (is_active);
create policy plans_admin_write on public.plans for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());

-- merchant accounts: owner
create policy merchant_owner_read on public.merchant_accounts for select to authenticated using (owner_id = auth.uid());
create policy merchant_owner_update on public.merchant_accounts for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy merchant_admin_update on public.merchant_accounts for update to authenticated using (public.is_super_admin());

-- integrations and their domains/settings: owner manages
create policy integrations_owner_all on public.website_integrations for all to authenticated
  using (public.owns_merchant(merchant_id)) with check (public.owns_merchant(merchant_id));
create policy domains_owner_all on public.integration_domains for all to authenticated
  using (public.owns_merchant(merchant_id)) with check (public.owns_merchant(merchant_id));
create policy settings_owner_read on public.integration_settings for select to authenticated using (public.owns_merchant(merchant_id));
create policy settings_owner_update on public.integration_settings for update to authenticated
  using (public.owns_merchant(merchant_id)) with check (public.owns_merchant(merchant_id));

-- API keys: owner can list and revoke; keys are created server-side (hash computed there).
create policy api_keys_owner_read on public.integration_api_keys for select to authenticated using (public.owns_merchant(merchant_id));
create policy api_keys_owner_update on public.integration_api_keys for update to authenticated
  using (public.owns_merchant(merchant_id)) with check (public.owns_merchant(merchant_id));

-- activity: owner read-only (writes come from the server)
create policy product_context_owner_read on public.product_context_sessions for select to authenticated using (public.owns_merchant(merchant_id));
create policy tryon_sessions_owner_read on public.tryon_sessions for select to authenticated using (public.owns_merchant(merchant_id));
create policy tryon_jobs_owner_read on public.tryon_jobs for select to authenticated using (public.owns_merchant(merchant_id));
-- tryon_results: no merchant policy. Shopper images are private to the shopper's session.
create policy subscriptions_owner_read on public.subscriptions for select to authenticated using (public.owns_merchant(merchant_id));
create policy credit_balances_owner_read on public.credit_balances for select to authenticated using (public.owns_merchant(merchant_id));
create policy credit_tx_owner_read on public.credit_transactions for select to authenticated using (public.owns_merchant(merchant_id));
create policy usage_owner_read on public.usage_logs for select to authenticated using (public.owns_merchant(merchant_id));
create policy analytics_owner_read on public.analytics_events for select to authenticated using (public.owns_merchant(merchant_id));
create policy audit_owner_read on public.audit_logs for select to authenticated using (public.owns_merchant(merchant_id));

-- ai providers: signed-in merchants can see which models are enabled (no secrets in this table); admins manage
create policy ai_providers_read on public.ai_providers for select to authenticated using (is_enabled);
create policy ai_providers_admin_write on public.ai_providers for all to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
-- webhook_events: service role only (plus admin read above).

-- Table privileges (RLS still applies on top).
grant usage on schema public to anon, authenticated;
grant select on public.plans to anon;
grant select on all tables in schema public to authenticated;
grant update on public.users, public.merchant_accounts, public.website_integrations, public.integration_domains,
  public.integration_settings, public.integration_api_keys to authenticated;
grant insert, delete on public.website_integrations, public.integration_domains to authenticated;
grant insert, update, delete on public.plans, public.ai_providers to authenticated;
-- The key hash is never readable from the client, even by its owner.
revoke select on public.integration_api_keys from authenticated;
grant select (id, integration_id, merchant_id, name, key_prefix, scopes, last_used_at, revoked_at, created_by, created_at)
  on public.integration_api_keys to authenticated;

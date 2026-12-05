-- TRYON AI core schema: an add-on virtual try-on service for EXISTING e-commerce websites.
--
-- TRYON AI never hosts stores, catalogues, inventory, carts or orders. The merchant's own
-- website stays the source of truth for products, images, variants, prices and checkout.
-- Product data reaches us only as short-lived `product_context_sessions`, detected by the
-- widget on the merchant's product page at try-on time.
--
-- `users` from the spec = public.users (1:1 with Supabase auth.users).

-- Supabase keeps extensions in the `extensions` schema (pgcrypto is preinstalled there). Do the same
-- locally, and give every function `search_path = public, extensions` so gen_random_bytes resolves.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;
set search_path = public, extensions;

create type public.user_role as enum ('merchant', 'super_admin');
create type public.integration_platform as enum ('shopify', 'woocommerce', 'html', 'custom_api', 'other');
create type public.integration_status as enum ('pending', 'active', 'paused', 'disabled');
create type public.product_category as enum (
  't_shirts','hoodies','pullovers','shirts','jackets','pants','jeans',
  'shorts','dresses','skirts','hats','shoes','accessories');
create type public.detection_source as enum ('json_ld', 'open_graph', 'shopify', 'woocommerce', 'selectors', 'js_api', 'server_api');
create type public.tryon_mode as enum ('photo', 'live_ar');
create type public.tryon_session_status as enum ('open', 'completed', 'abandoned');
create type public.tryon_status as enum ('queued', 'processing', 'succeeded', 'failed', 'canceled');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');
create type public.credit_tx_type as enum ('grant', 'purchase', 'reserve', 'release', 'consume', 'admin_adjustment', 'expire');

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- users ----------------------------------------------------------------------------
create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'merchant',
  full_name text not null default '' check (char_length(full_name) <= 80),
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- plans --------------------------------------------------------------------------
create table public.plans (
  id text primary key,
  name text not null,
  price_monthly_cents integer not null check (price_monthly_cents >= 0),
  price_yearly_cents integer check (price_yearly_cents >= 0),
  currency char(3) not null default 'EUR',
  monthly_credits integer not null check (monthly_credits >= 0),
  max_integrations integer not null default 1 check (max_integrations >= 1),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- merchant accounts: the billing/tenant unit. One owner today; team members later.
create table public.merchant_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users (id) on delete cascade,
  company_name text not null check (char_length(company_name) between 2 and 80),
  billing_email citext,
  country char(2),
  photo_retention_hours integer not null default 24 check (photo_retention_hours between 1 and 720),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index merchant_accounts_owner_idx on public.merchant_accounts (owner_id);

-- Public site key: pk_live_ + 24 base62 characters (~143 bits). Not a secret: it identifies the
-- integration in the snippet. Abuse protection comes from the domain allow-list and rate limits.
create or replace function public.gen_site_key() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  chars constant text := 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  b bytea := gen_random_bytes(24);
  out text := 'pk_live_';
begin
  for i in 0..23 loop
    out := out || substr(chars, (get_byte(b, i) % 62) + 1, 1);
  end loop;
  return out;
end $$;

-- website integrations: one EXISTING external website (not a store we host) ----------
create table public.website_integrations (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  platform public.integration_platform not null default 'html',
  status public.integration_status not null default 'pending',
  -- Public, non-secret key embedded in the snippet: data-site-key="pk_live_…"
  public_site_key text not null unique default public.gen_site_key() check (public_site_key ~ '^pk_(live|test)_[A-Za-z0-9]{24}$'),
  installed_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index website_integrations_merchant_idx on public.website_integrations (merchant_id);

-- domains allowed to load the widget for an integration -------------------------------
create table public.integration_domains (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  hostname citext not null check (hostname ~ '^(localhost|([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$'),
  include_subdomains boolean not null default false,
  is_primary boolean not null default false,
  verification_token text not null default encode(gen_random_bytes(16), 'hex'),
  verified_at timestamptz,
  verification_method text check (verification_method in ('html_snippet', 'meta_tag', 'dns_txt', 'platform_app', 'manual')),
  last_check_at timestamptz,
  last_check_error text,
  created_at timestamptz not null default now(),
  unique (integration_id, hostname)
);
create index integration_domains_hostname_idx on public.integration_domains (hostname);
create unique index integration_domains_one_primary on public.integration_domains (integration_id) where is_primary;
-- A hostname can be verified by only one merchant at a time.
create unique index integration_domains_verified_owner on public.integration_domains (hostname) where verified_at is not null;

-- widget, detection and try-on settings per integration --------------------------------
create table public.integration_settings (
  integration_id uuid primary key references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  button_label text not null default 'Try it on' check (char_length(button_label) between 1 and 40),
  button_placement text not null default 'after_add_to_cart' check (button_placement in ('after_add_to_cart', 'before_add_to_cart', 'floating', 'custom')),
  button_style jsonb not null default '{"background":"#111111","color":"#ffffff","radius":10,"fullWidth":true}'::jsonb,
  accent_color text not null default '#e5484d' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  theme text not null default 'auto' check (theme in ('auto', 'light', 'dark')),
  locale text not null default 'auto',
  show_branding boolean not null default true,
  photo_enabled boolean not null default true,
  live_ar_enabled boolean not null default false,
  enabled_categories public.product_category[] not null default
    '{t_shirts,hoodies,pullovers,shirts,jackets,pants,jeans,shorts,dresses,skirts}',
  default_category public.product_category,
  -- Product page detection: which pages are product pages and merchant CSS selector fallbacks.
  product_url_patterns text[] not null default '{}',
  selectors jsonb not null default '{}'::jsonb,
  daily_tryon_limit integer not null default 500 check (daily_tryon_limit between 1 and 100000),
  updated_at timestamptz not null default now(),
  check (photo_enabled or live_ar_enabled)
);

-- server-side secret keys for the developer API (never stored in clear) --------------
create table public.integration_api_keys (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  name text not null default 'Server key' check (char_length(name) between 1 and 60),
  key_prefix text not null unique,
  key_hash text not null,
  scopes text[] not null default '{tryon:write,tryon:read}',
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index integration_api_keys_integration_idx on public.integration_api_keys (integration_id);

-- temporary product context: what the widget detected on the merchant's page ----------
-- NOT a catalogue: rows expire and are deleted by the retention job.
create table public.product_context_sessions (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  source public.detection_source not null,
  page_url text not null check (page_url ~ '^https?://'),
  product_url text check (product_url ~ '^https?://'),
  external_product_id text check (char_length(external_product_id) <= 120),
  external_variant_id text check (char_length(external_variant_id) <= 120),
  name text not null check (char_length(name) between 1 and 200),
  image_url text not null check (image_url ~ '^https://'),
  category public.product_category,
  color text check (char_length(color) <= 60),
  size text check (char_length(size) <= 40),
  price numeric(12, 2) check (price >= 0),
  currency char(3),
  variants jsonb not null default '[]'::jsonb,
  visitor_id text check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now()
);
create index product_context_integration_idx on public.product_context_sessions (integration_id, created_at desc);
create index product_context_expiry_idx on public.product_context_sessions (expires_at);

-- try-on sessions: one shopper opening the modal on one product page ---------------
create table public.tryon_sessions (
  id uuid primary key default gen_random_uuid(),
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  product_context_id uuid references public.product_context_sessions (id) on delete set null,
  mode public.tryon_mode not null default 'photo',
  status public.tryon_session_status not null default 'open',
  origin text not null,
  visitor_id text check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  consent_at timestamptz,
  consent_text_version text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
create index tryon_sessions_integration_idx on public.tryon_sessions (integration_id, created_at desc);
create index tryon_sessions_merchant_idx on public.tryon_sessions (merchant_id, created_at desc);

-- try-on jobs & results ---------------------------------------------------------------
create table public.tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  tryon_session_id uuid references public.tryon_sessions (id) on delete set null,
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  product_context_id uuid references public.product_context_sessions (id) on delete set null,
  product_name text not null default '',
  category public.product_category,
  garment_image_url text not null check (garment_image_url ~ '^https://'),
  person_image_path text,
  status public.tryon_status not null default 'queued',
  provider text not null,
  provider_model text,
  provider_job_id text,
  credits_reserved integer not null default 0 check (credits_reserved >= 0),
  credits_charged integer not null default 0 check (credits_charged >= 0),
  error_code text,
  error_message text,
  source text not null default 'widget' check (source in ('widget', 'api')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tryon_jobs_merchant_idx on public.tryon_jobs (merchant_id, created_at desc);
create index tryon_jobs_integration_idx on public.tryon_jobs (integration_id, created_at desc);
create index tryon_jobs_status_idx on public.tryon_jobs (status) where status in ('queued', 'processing');
create unique index tryon_jobs_provider_uq on public.tryon_jobs (provider, provider_job_id) where provider_job_id is not null;

create table public.tryon_results (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.tryon_jobs (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  storage_path text not null unique,
  image_index integer not null default 0,
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now()
);
create index tryon_results_job_idx on public.tryon_results (job_id);
create index tryon_results_expiry_idx on public.tryon_results (expires_at);

-- AI providers (configuration only; API keys live in server env) ------------------------
create table public.ai_providers (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  mode public.tryon_mode not null default 'photo',
  is_enabled boolean not null default false,
  priority integer not null default 100,
  supported_categories public.product_category[] not null default '{}',
  cost_per_image_cents integer,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, model)
);

-- billing --------------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  plan_id text not null references public.plans (id),
  status public.subscription_status not null default 'trialing',
  billing_interval text not null default 'month' check (billing_interval in ('month', 'year')),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default now() + interval '14 days',
  cancel_at_period_end boolean not null default false,
  payment_provider text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscriptions_one_live_per_merchant on public.subscriptions (merchant_id) where status <> 'canceled';
create unique index subscriptions_external_uq on public.subscriptions (payment_provider, external_subscription_id) where external_subscription_id is not null;

create table public.credit_balances (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null unique references public.merchant_accounts (id) on delete cascade,
  balance integer not null default 0,
  reserved integer not null default 0,
  lifetime_consumed integer not null default 0,
  updated_at timestamptz not null default now(),
  check (reserved >= 0 and balance >= reserved)
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  balance_id uuid not null references public.credit_balances (id) on delete cascade,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  type public.credit_tx_type not null,
  amount integer not null check (amount <> 0),
  balance_after integer not null,
  reserved_after integer not null,
  job_id uuid references public.tryon_jobs (id) on delete set null,
  external_payment_id text,
  note text check (char_length(note) <= 500),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index credit_tx_merchant_idx on public.credit_transactions (merchant_id, created_at desc);
create unique index credit_tx_job_settle_uq on public.credit_transactions (job_id, type) where job_id is not null;

-- usage, analytics, webhooks, audit -------------------------------------------------------
create table public.usage_logs (
  id bigint generated always as identity primary key,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  integration_id uuid references public.website_integrations (id) on delete set null,
  kind text not null check (kind in ('photo_tryon', 'live_ar_session', 'api_request', 'widget_load')),
  quantity integer not null default 1 check (quantity > 0),
  credits integer not null default 0 check (credits >= 0),
  job_id uuid references public.tryon_jobs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index usage_logs_merchant_idx on public.usage_logs (merchant_id, created_at desc);

create table public.analytics_events (
  id bigint generated always as identity primary key,
  merchant_id uuid not null references public.merchant_accounts (id) on delete cascade,
  integration_id uuid not null references public.website_integrations (id) on delete cascade,
  tryon_session_id uuid references public.tryon_sessions (id) on delete set null,
  event text not null check (event in (
    'widget_loaded', 'product_detected', 'product_not_detected', 'button_shown', 'button_clicked',
    'modal_opened', 'photo_selected', 'tryon_started', 'tryon_succeeded', 'tryon_failed',
    'live_ar_started', 'result_downloaded', 'return_to_product', 'modal_closed')),
  visitor_id text check (visitor_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  page_path text check (char_length(page_path) <= 500),
  product_name text check (char_length(product_name) <= 200),
  properties jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index analytics_events_integration_idx on public.analytics_events (integration_id, created_at desc);
create index analytics_events_merchant_idx on public.analytics_events (merchant_id, event, created_at desc);

create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('fashn', 'shopify', 'woocommerce', 'payments')),
  external_id text not null,
  event_type text not null,
  merchant_id uuid references public.merchant_accounts (id) on delete set null,
  signature_valid boolean not null,
  payload jsonb not null default '{}'::jsonb,
  processed_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  unique (source, external_id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users (id) on delete set null,
  merchant_id uuid references public.merchant_accounts (id) on delete set null,
  action text not null,
  target_table text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index audit_logs_merchant_idx on public.audit_logs (merchant_id, created_at desc);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['users','plans','merchant_accounts','website_integrations','integration_settings',
                           'tryon_jobs','ai_providers','subscriptions']
  loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

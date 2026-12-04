-- TRYME AI core schema.
-- `users` are Supabase auth.users; app data hangs off public.profiles (1:1).
-- All primary keys are UUIDs (except plans, keyed by a stable text id).

create extension if not exists pgcrypto;
create extension if not exists citext;

create type public.user_role as enum ('merchant', 'customer', 'super_admin');
create type public.product_category as enum (
  't_shirts','hoodies','pullovers','shirts','jackets','pants','jeans',
  'shorts','dresses','skirts','hats','shoes','accessories');
create type public.product_status as enum ('draft', 'active', 'archived');
create type public.tryon_mode as enum ('photo', 'live_ar');
create type public.tryon_status as enum ('queued', 'processing', 'succeeded', 'failed', 'canceled');
create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'incomplete');
create type public.credit_tx_type as enum ('grant', 'purchase', 'reserve', 'release', 'consume', 'admin_adjustment', 'expire');
create type public.order_kind as enum ('subscription', 'credit_pack');
create type public.payment_status as enum ('pending', 'paid', 'failed', 'refunded');
create type public.integration_kind as enum ('shopify', 'woocommerce', 'widget', 'api_key', 'webhook');
create type public.ticket_status as enum ('open', 'pending', 'resolved', 'closed');

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- profiles -----------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null default 'customer',
  full_name text not null default '' check (char_length(full_name) <= 80),
  avatar_path text,
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- plans (configurable, seeded from the spec's examples) ---------------------
create table public.plans (
  id text primary key,
  name text not null,
  price_monthly_cents integer not null check (price_monthly_cents >= 0),
  currency char(3) not null default 'EUR',
  monthly_credits integer not null check (monthly_credits >= 0),
  max_stores integer not null default 1 check (max_stores >= 1),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- stores ---------------------------------------------------------------------
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  slug citext not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$'),
  description text not null default '',
  logo_path text,
  website_url text,
  default_currency char(3) not null default 'EUR',
  photo_retention_days integer not null default 30 check (photo_retention_days between 1 and 365),
  is_suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index stores_owner_idx on public.stores (owner_id);

-- categories (store_id null = platform-wide default category) ---------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references public.stores (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind public.product_category not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_store_name_uq on public.categories (coalesce(store_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));

-- products ---------------------------------------------------------------------
create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  category public.product_category not null,
  name text not null check (char_length(name) between 2 and 120),
  description text not null default '' check (char_length(description) <= 4000),
  price numeric(12, 2) not null default 0 check (price >= 0),
  currency char(3) not null default 'EUR',
  status public.product_status not null default 'draft',
  external_url text check (external_url is null or external_url ~ '^https?://'),
  tryon_enabled boolean not null default true,
  share_token text not null unique default encode(gen_random_bytes(9), 'base64'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_store_idx on public.products (store_id, status, created_at desc);
create index products_category_idx on public.products (store_id, category);

create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  storage_path text not null unique,
  position integer not null default 0,
  is_primary boolean not null default false,
  width integer, height integer,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on public.product_images (product_id, position);
create unique index product_images_one_primary on public.product_images (product_id) where is_primary;

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  color text check (char_length(color) <= 40),
  color_hex text check (color_hex ~ '^#[0-9a-fA-F]{6}$'),
  size text check (char_length(size) <= 20),
  sku text check (char_length(sku) <= 64),
  stock integer not null default 0 check (stock >= 0),
  price_override numeric(12, 2) check (price_override >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, color, size)
);
create index product_variants_product_idx on public.product_variants (product_id);
create unique index product_variants_store_sku_uq on public.product_variants (store_id, sku) where sku is not null;

-- customer photos (private; owner is a signed-in user OR an anonymous link session)
create table public.customer_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete cascade,
  anon_session_id text check (anon_session_id ~ '^[A-Za-z0-9_-]{16,64}$'),
  store_id uuid references public.stores (id) on delete set null,
  storage_path text not null unique,
  width integer, height integer,
  consent_at timestamptz,
  consent_text_version text,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  check (owner_id is not null or anon_session_id is not null)
);
create index customer_photos_owner_idx on public.customer_photos (owner_id);
create index customer_photos_anon_idx on public.customer_photos (anon_session_id);
create index customer_photos_expiry_idx on public.customer_photos (expires_at);

-- try-on jobs & results ---------------------------------------------------------
create table public.tryon_jobs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  customer_photo_id uuid references public.customer_photos (id) on delete set null,
  customer_id uuid references public.profiles (id) on delete set null,
  anon_session_id text,
  mode public.tryon_mode not null default 'photo',
  status public.tryon_status not null default 'queued',
  provider text not null,
  provider_model text,
  provider_job_id text,
  credits_reserved integer not null default 0 check (credits_reserved >= 0),
  credits_charged integer not null default 0 check (credits_charged >= 0),
  provider_cost_cents integer,
  error_code text,
  error_message text,
  source text not null default 'web' check (source in ('web', 'link', 'widget', 'mobile', 'api')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index tryon_jobs_store_idx on public.tryon_jobs (store_id, created_at desc);
create index tryon_jobs_status_idx on public.tryon_jobs (status) where status in ('queued', 'processing');
create index tryon_jobs_customer_idx on public.tryon_jobs (customer_id);
create unique index tryon_jobs_provider_uq on public.tryon_jobs (provider, provider_job_id) where provider_job_id is not null;

create table public.tryon_results (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.tryon_jobs (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  storage_path text not null unique,
  image_index integer not null default 0,
  width integer, height integer,
  saved_by_customer boolean not null default false,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now()
);
create index tryon_results_job_idx on public.tryon_results (job_id);

-- billing ----------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  plan_id text not null references public.plans (id),
  status public.subscription_status not null default 'trialing',
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default now() + interval '14 days',
  cancel_at_period_end boolean not null default false,
  payment_provider text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index subscriptions_one_live_per_store on public.subscriptions (store_id) where status <> 'canceled';
create unique index subscriptions_external_uq on public.subscriptions (payment_provider, external_subscription_id) where external_subscription_id is not null;

create table public.credit_wallets (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null unique references public.stores (id) on delete cascade,
  balance integer not null default 0,
  reserved integer not null default 0,
  lifetime_consumed integer not null default 0,
  updated_at timestamptz not null default now(),
  check (reserved >= 0 and balance >= reserved)
);

create table public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.credit_wallets (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  type public.credit_tx_type not null,
  amount integer not null check (amount <> 0),
  balance_after integer not null,
  reserved_after integer not null,
  job_id uuid references public.tryon_jobs (id) on delete set null,
  order_id uuid,
  note text check (char_length(note) <= 500),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index credit_tx_store_idx on public.credit_transactions (store_id, created_at desc);
create unique index credit_tx_job_settle_uq on public.credit_transactions (job_id, type) where job_id is not null;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind public.order_kind not null,
  plan_id text references public.plans (id),
  credits integer not null default 0 check (credits >= 0),
  amount_cents integer not null check (amount_cents >= 0),
  currency char(3) not null default 'EUR',
  payment_status public.payment_status not null default 'pending',
  payment_provider text,
  external_payment_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_store_idx on public.orders (store_id, created_at desc);
alter table public.credit_transactions add constraint credit_tx_order_fk foreign key (order_id) references public.orders (id) on delete set null;

-- integrations (Shopify, widget, API keys, webhooks). Secrets are never stored in clear.
create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores (id) on delete cascade,
  kind public.integration_kind not null,
  name text not null default '',
  is_enabled boolean not null default true,
  config jsonb not null default '{}'::jsonb,
  key_prefix text,
  key_hash text,
  webhook_url text check (webhook_url is null or webhook_url ~ '^https://'),
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index integrations_store_idx on public.integrations (store_id);
create unique index integrations_key_prefix_uq on public.integrations (key_prefix) where key_prefix is not null;

-- notifications ----------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  link text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- provider configuration (no secrets: API keys live in server env) -------------------
create table public.provider_configs (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  model text not null,
  is_enabled boolean not null default false,
  priority integer not null default 100,
  supported_categories public.product_category[] not null default '{}',
  cost_per_image_cents integer,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, model)
);

-- support & audit -------------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles (id) on delete set null,
  store_id uuid references public.stores (id) on delete set null,
  subject text not null check (char_length(subject) between 3 and 140),
  body text not null check (char_length(body) <= 5000),
  status public.ticket_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_table text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  ip inet,
  created_at timestamptz not null default now()
);
create index admin_logs_created_idx on public.admin_logs (created_at desc);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','plans','stores','categories','products','product_variants','tryon_jobs',
                           'subscriptions','orders','integrations','provider_configs','support_tickets']
  loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
  end loop;
end $$;

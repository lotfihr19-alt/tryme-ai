# Setup

## Requirements

* Node 22 and pnpm 10 (`corepack enable`)
* A Supabase project (cloud) or the Supabase CLI with Docker for local development
* Optional: a FASHN API key for real try-ons (https://app.fashn.ai/api)

## 1. Install

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
```

## 2. Database

### Local (Docker)

```bash
npx supabase@2 start            # prints API URL, anon key and service_role key
npx supabase@2 db reset         # applies supabase/migrations and supabase/seed.sql
```

Copy the printed values into `apps/web/.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
```

### Cloud

1. Create a project at https://supabase.com (pick an EU region if your merchants are in Europe).
2. `npx supabase@2 link --project-ref <ref>` then `npx supabase@2 db push`.
3. Run `supabase/seed.sql` once in the SQL editor (plans and AI provider rows).
4. Auth > URL configuration: set Site URL to your app URL and add `<app-url>/auth/callback` to redirect URLs.
5. Copy URL, anon key and service role key from Project settings > API into Vercel env vars.

### Make yourself super admin

Sign up normally, then in the SQL editor:

```sql
update public.users set role = 'super_admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## 3. Widget API and AI try-on

```
WIDGET_SESSION_SECRET=<openssl rand -hex 32>   # required for shoppers to start try-ons
CRON_SECRET=<openssl rand -hex 24>             # protects the hourly retention job
TRYON_PROVIDER=fashn
FASHN_API_KEY=fa-...
FASHN_MODEL=tryon-v1.6
```

Without a key the app runs normally and shows "AI try-on not connected" where relevant.
`GET /api/health` shows what is configured (never the secret values).

## 4. Run

```bash
pnpm dev          # builds widget.js + the WooCommerce zip, then http://localhost:3000
pnpm test         # unit tests (detection, integrations, services, config)
pnpm test:db      # migrations + RLS tests on a throwaway local Postgres (needs postgres binaries)
pnpm --filter @tryme/widget test:e2e   # widget in real Chrome on a sample product page
pnpm build        # production build of the web app
```

### Try the widget on a local page

1. Sign up and add a website. The dashboard accepts public domains only, so for local testing add
   `localhost` as a verified domain in the SQL editor: `insert into integration_domains (integration_id, merchant_id, hostname, verified_at, verification_method) values ('<id>', '<merchant>', 'localhost', now(), 'platform_app');`
2. Serve any HTML product page on `http://localhost:<port>` with
   `<script src="http://localhost:3000/widget.js" data-site-key="pk_live_…" async></script>`.
3. Add `?tryon_debug=1` to the page URL to see what was detected in the console.

## 5. Deploy (web)

Vercel: import the repo, set root directory `apps/web`, framework Next.js, install
command `pnpm install`, and add the env vars above. Never add the service role key,
FASHN key or widget secret as `NEXT_PUBLIC_*`.

Add a cron job calling `GET /api/cron/cleanup` hourly with `Authorization: Bearer $CRON_SECRET`
(Vercel Cron sends this header automatically when `CRON_SECRET` is set).

### Widget CDN (`https://cdn.tryonai.com/widget.js`)

`widget.js` is built into `apps/web/public/widget.js` (and `/v1/widget.js`). Point the CDN host at the
app origin with a pass-through for `/widget.js` and `/v1/widget.js` (cache 5 minutes / 1 hour), or upload
the built file to any static CDN. If the CDN host is not the API host, build with
`TRYON_WIDGET_API_BASE=https://app.tryonai.com` so the widget knows where to call. Merchants can also set
`data-api-base` on the script tag.

## External services and what each needs

| Service | Needed for | Credentials | Status |
|---|---|---|---|
| Supabase | Auth, database, storage | URL, anon key, service role key | Required to sign in |
| FASHN API | Photo try-on | `FASHN_API_KEY` | Adapter built and tested against the documented API; not called without a key |
| Redis (Upstash or similar) | Shared rate limits across instances | `REDIS_URL` | In-memory limiter today |
| Payment provider | Subscriptions, credit packs | TBD after checking country availability | Next phase |
| Shopify Partner account | Publishing the theme app extension | App client id | Extension built in `integrations/shopify` |
| CDN | Serving widget.js at cdn.tryonai.com | DNS + CDN config | Any static CDN or a pass-through to the app |

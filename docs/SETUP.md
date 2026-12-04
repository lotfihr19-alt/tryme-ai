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
3. Run `supabase/seed.sql` once in the SQL editor (plans, default categories, provider rows).
4. Auth > URL configuration: set Site URL to your app URL and add `<app-url>/auth/callback` to redirect URLs.
5. Copy URL, anon key and service role key from Project settings > API into Vercel env vars.

### Make yourself super admin

Sign up normally, then in the SQL editor:

```sql
update public.profiles set role = 'super_admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## 3. AI try-on (optional in Phase 1)

```
TRYON_PROVIDER=fashn
FASHN_API_KEY=fa-...
FASHN_MODEL=tryon-v1.6
```

Without a key the app runs normally and shows "AI try-on not connected" where relevant.
`GET /api/health` shows what is configured (never the secret values).

## 4. Run

```bash
pnpm dev          # http://localhost:3000
pnpm test         # unit tests (services, config)
pnpm test:db      # migrations + RLS tests on a throwaway local Postgres (needs postgres binaries)
pnpm build        # production build of the web app
```

## 5. Deploy (web)

Vercel: import the repo, set root directory `apps/web`, framework Next.js, install
command `pnpm install`, and add the env vars above. Never add the service role key or
FASHN key as `NEXT_PUBLIC_*`.

## External services and what each needs

| Service | Needed for | Credentials | Status |
|---|---|---|---|
| Supabase | Auth, database, storage | URL, anon key, service role key | Required to sign in |
| FASHN API | Photo try-on | `FASHN_API_KEY` | Adapter built and tested against the documented API; not called without a key |
| Redis (Upstash or similar) | Try-on queue, rate limits | `REDIS_URL` | Phase 3 |
| Payment provider | Subscriptions, credit packs | TBD after checking country availability | Phase 5 |
| Shopify | Store sync, try-on button | Shopify app credentials | Phase 5 |

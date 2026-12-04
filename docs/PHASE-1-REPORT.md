# Phase 1 report: foundation

Date: 4 December 2026

## What was implemented

* **Monorepo** (pnpm workspaces): `apps/web`, `apps/mobile` (Expo scaffold), `packages/{types,config,ui}`,
  `services/{ai-engine,tryon-service,billing,storage}`, `supabase/{migrations,functions,tests}`, `docs`.
* **Database** (4 migrations): all 17 entities from the spec plus `plans`, `provider_configs` and
  `support_tickets`; UUID keys, timestamps, foreign keys, indexes; RLS on every table; private storage
  buckets with per-store / per-user folder policies; sign-up trigger that creates profile, store,
  14-day Starter trial and 20 trial credits; atomic credit ledger (`reserve_credits`, `settle_credits`,
  `admin_adjust_credits`); dashboard stats function; public share-link lookup.
* **Design system**: tokens for light and dark themes (ink, porcelain, signal vermilion, blush), Bodoni
  Moda + Inter, arched-mirror brand mark, Button / Input / Textarea / Select / Label / Card / Badge /
  EmptyState components.
* **Landing page**: hero with brand illustration (labelled as illustration, not AI output), how it
  works, merchants and customers, privacy, pricing from the plan config. Responsive, light and dark.
* **Authentication** (Supabase Auth): sign up as store or shopper, log in, log out, forgot and reset
  password, email-confirmation callback, middleware session refresh, server-side role gates.
  Sign-up can never grant `super_admin`.
* **Merchant dashboard**: overview (the 5 spec statistics, 14-day sessions chart, plan and credits,
  getting-started checklist), products list, add product (details, category, price, status, external
  link, colour x size variants with stock, up to 8 images validated by bytes on the server and uploaded
  to Storage, rollback on failure), try-on history, credits & plan with ledger history, store settings
  (including customer-photo retention). Loading, error and empty states.
* **AI provider layer**: `TryOnProvider` interface, FASHN adapter for `tryon-v1.6` and `tryon-max`
  (request shapes, status mapping, error mapping, credit header), provider registry, and the try-on
  orchestration that reserves a credit, consumes it only on success and releases it on any failure.
  No mock provider: without a key the app says try-on is not connected.
* **Pricing**: €19 / €49 / €99 with 120 / 300 / 650 credits (approved 4 Dec), seeded into `plans` and
  editable there.
* **Customer and admin stubs**: `/account` (customer home, empty state) and `/admin` (live platform
  counts and provider status) so every role lands somewhere real.
* `GET /api/health` reports which integrations are configured, without revealing secrets.
* CI workflow: typecheck, unit tests, database tests, build.

## Tests run

| Suite | Result |
|---|---|
| Unit tests (`pnpm test`): credits, FASHN adapter, try-on flow, image validation, config | 25 / 25 pass |
| Database tests (`pnpm test:db`): migrations + 24 RLS and ledger checks on Postgres 16 | all pass |
| Migrations on a real local Supabase stack (Postgres 17, GoTrue, Storage, PostgREST) | apply cleanly |
| Browser end-to-end (`apps/web/e2e/smoke.mjs`) against that stack | 17 / 17 checks pass |
| `next build` | passes |

Key checks covered: merchant B cannot read, insert or update merchant A's products, store, wallet or
storage folder; merchants cannot see customer photos; anonymous visitors only see active products;
customers cannot make themselves admin; ledger functions are server-only; a successful try-on costs 1
credit, a failed one costs 0, and a job can't be charged twice; admin credit changes are audited.

## What is working now

With Supabase configured: sign up, log in, log out, password reset, merchant dashboard with real data,
product creation with images and variants, store settings, credit history. Without Supabase: the landing
page works and auth pages explain what's missing.

## What requires API credentials

| Needs | For | Variables |
|---|---|---|
| Supabase project | Accounts, database, storage | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| FASHN API key | Generating try-ons (Phase 3) | `FASHN_API_KEY`, `FASHN_MODEL` |
| Redis | Try-on queue and rate limits (Phase 3) | `REDIS_URL` |
| Payment provider | Subscriptions and credit packs (Phase 5) | to be chosen after checking country availability |

## What remains

* **Phase 2**: product details and edit, image reordering and deletion, categories page, variant
  editor, share-link management, profile settings.
* **Phase 3**: `/api/tryon` endpoints, photo upload with consent for logged-out shoppers, queue worker
  (or FASHN webhooks), result storage and signed URLs, rate limiting, retention cleanup job.
* **Phase 4**: customer fitting room (gallery, colour and size, upload or camera, processing animation,
  before/after, save and share, back to the store), live camera AR prototype with body tracking,
  Expo app.
* **Phase 5**: full admin, subscriptions and payments, Shopify app and embeddable widget, merchant API
  keys and webhooks.
* **Phase 6**: security audit, performance, deployment runbook.

## Known limitations

* Next.js 15.5 is used (Next 16 is out); upgrading is a small, separate task.
* Hats, shoes and accessories can be catalogued but FASHN `tryon-v1.6` can't try them on; that needs
  `tryon-max` (FASHN preview model).
* Local Supabase in some container environments needs `[realtime] enabled = false` in
  `supabase/config.toml` (IPv6 issue); not needed on a normal machine or in the cloud.

## How to run and test

See [SETUP.md](SETUP.md). Short version:

```bash
pnpm install
npx supabase@2 start && npx supabase@2 db reset
cp apps/web/.env.example apps/web/.env.local   # paste the keys `supabase start` printed
pnpm dev
pnpm test && pnpm test:db
BASE_URL=http://localhost:3000 node apps/web/e2e/smoke.mjs
```

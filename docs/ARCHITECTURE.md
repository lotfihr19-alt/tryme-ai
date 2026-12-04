# TRYME AI architecture

## System overview

```
            ┌─────────────── apps/web (Next.js, Vercel) ────────────────┐
 Browser ──▶│ Pages (RSC)  ·  Server Actions  ·  Route handlers /api/*   │
            │        │                │                    │             │
            │   @tryme/ui        @tryme/types        services/*         │
            └────────┼────────────────┼────────────────────┼─────────────┘
                     │ anon key + user JWT (RLS)           │ service role (server only)
                     ▼                                     ▼
            ┌────────────── Supabase ───────────────┐   ┌──────────────┐
            │ Auth · Postgres (RLS) · Storage        │   │ FASHN API    │
            └────────────────────────────────────────┘   └──────────────┘
 apps/mobile (Expo) ──▶ same /api/* REST endpoints (Phase 4)
```

* **Web**: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, shadcn-style
  components in `packages/ui`, Lucide icons.
* **Data**: Supabase Postgres with Row Level Security on every table; Supabase Auth
  for identity; Supabase Storage for images.
* **AI**: `services/ai-engine` defines a `TryOnProvider` interface. `FashnProvider` is
  the first implementation. The app never calls FASHN from the browser and never
  exposes `FASHN_API_KEY`.
* **Jobs**: `services/tryon-service` owns the try-on state machine
  (`queued → processing → succeeded | failed | canceled`). Phase 3 runs `advanceJob`
  from a queue worker (BullMQ on Redis when `REDIS_URL` is set) or FASHN webhooks.
* **Mobile**: Expo app (scaffold) that will use the same REST API.

## Repository layout

| Path | What lives there |
|---|---|
| `apps/web` | Next.js web app: landing, auth, merchant dashboard, admin, API routes |
| `apps/mobile` | Expo / React Native app (scaffold; Phase 4) |
| `packages/types` | Domain types and zod input schemas shared by web, API and mobile |
| `packages/config` | Plans, categories, image rules, env schema |
| `packages/ui` | Design tokens (`tokens.css`) and base components (Button, Input, Card, Badge, Logo, EmptyState) |
| `services/ai-engine` | Provider abstraction + FASHN adapter |
| `services/tryon-service` | Photo try-on orchestration (credits reserve/consume/release) |
| `services/billing` | Credit wallet rules, subscription gating, price formatting |
| `services/storage` | Bucket names, safe storage paths, byte-level image validation |
| `supabase/migrations` | Schema, functions, RLS, storage policies |
| `supabase/tests` | RLS and ledger tests runnable on plain Postgres |
| `docs` | Architecture, setup, phase reports |

## Roles and access

| Role | How it's assigned | Can do |
|---|---|---|
| `merchant` | Sign-up choice "Sell clothes" | Own store, products, images, variants; read own jobs, wallet, subscription |
| `customer` | Sign-up choice "Try on clothes" | Own photos and results |
| anonymous visitor | Opens a merchant's share link | Read active products via `public_product(share_token)`; uploads go through the server |
| `super_admin` | Only set manually in SQL (never from sign-up) | Read everything; adjust credits (audited); manage plans and providers |

Role escalation is blocked by a trigger (`guard_profile_role`). Merchant isolation is
enforced in Postgres, not only in the UI: `owns_store()` gates every store-scoped
policy, and storage paths start with the store id.

## Data model

```
auth.users 1─1 profiles 1─* stores 1─* products 1─* product_images
                               │            └──* product_variants
                               ├─1 credit_wallets 1─* credit_transactions
                               ├─* subscriptions *─1 plans
                               ├─* orders
                               ├─* integrations
                               └─* tryon_jobs 1─* tryon_results
customer_photos (owner = user or anonymous session) ─* tryon_jobs
profiles 1─* notifications · support_tickets · admin_logs
provider_configs (no secrets)
```

All keys are UUIDs (plans use a stable text id), every table has `created_at` and
most have `updated_at` (trigger-maintained). `users` from the spec is Supabase's
`auth.users`; app data hangs off `profiles`.

## Credits

* `available = balance − reserved`.
* Starting a try-on **reserves** 1 credit (`reserve_credits`, row-locked).
* A successful result **consumes** it (`settle_credits(job, 'consume')`).
* Any failure or cancel **releases** it (`settle_credits(job, 'release')`).
* Settling is idempotent: a job can be charged at most once (unique index on
  `credit_transactions(job_id, type)` plus the `credits_reserved = 0` check).
* Both functions are executable only by the service role.

This matches FASHN's own billing (failed predictions are not billed by FASHN either).

## AI provider abstraction

```ts
interface TryOnProvider {
  id: string;
  supports(family: GarmentFamily): boolean;
  submit(input): Promise<{ providerJobId }>;
  getStatus(id): Promise<ProviderStatus>;
}
```

* `createTryOnProvider(env)` is the only switch point. Adding Kling, Replicate or a
  self-hosted model means one new class and one `case`.
* There is no mock provider. Without a key, the app says try-on is not configured.
* FASHN `tryon-v1.6` supports tops, bottoms and one-pieces. Hats, shoes and
  accessories need `tryon-max` (preview). Products in those categories can be
  catalogued now; the try-on button stays hidden until a supporting model is enabled.

## Live camera (Phase 4, separate module)

Live AR is a separate module from photo generation. The plan is a browser/app camera
preview with body tracking (MediaPipe Pose landmarks) and a 2D garment overlay
anchored to shoulders and hips, clearly labelled "AR preview". It will not call the
AI provider per frame and will not be presented as AI output. A "capture" button can
hand the captured frame to the photo try-on pipeline for a real AI render.

## Security notes

* Secrets only in server env; `NEXT_PUBLIC_*` holds only the Supabase URL and anon key.
* Middleware validates the session with `auth.getUser()` on protected routes; pages
  also check the role server-side; RLS is the final gate.
* Uploaded images are validated by magic bytes and dimensions on the server
  (`services/storage`), never trusted by extension or client MIME type.
* `customer-photos` and `tryon-results` buckets are private; results are served by
  short-lived signed URLs. `product-images` is public-read (catalogue images).
* Customer photos carry `consent_at` and `expires_at`; the store sets retention
  (1–365 days). The deletion job ships in Phase 3.
* Security headers set in `next.config.ts`. Rate limiting for try-on endpoints ships
  with the API in Phase 3 (per IP and per store, Redis-backed).

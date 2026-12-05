# TRYON AI architecture

TRYON AI is an **add-on virtual try-on service for existing e-commerce websites**. It is not a store
builder, marketplace or catalogue. The merchant's website stays the source of truth for products,
images, variants, prices, sizes, cart, orders and checkout. TRYON AI only adds try-on.

## Merchant workflow

1. Create a TRYON AI account (a merchant account is created with a 14-day trial and 20 credits).
2. Choose the integration method: Shopify app embed, WooCommerce plugin, HTML snippet or developer API.
3. Register the website's domain → a **website integration** with a unique **public site key**.
4. Install the snippet or plugin:
   `<script src="https://cdn.tryonai.com/widget.js" data-site-key="pk_live_…" async></script>`
5. The first page view from that domain triggers **ownership verification** automatically: the server
   fetches the homepage and finds the snippet with this site key (or a meta tag / DNS TXT record).
6. On product pages the widget **detects the product** and shows the **Try it on** button.
7. Shoppers use AI photo try-on or the live camera preview inside a modal on the same page.
8. They return to the product and keep shopping on the merchant's site.

## System overview

```
 Merchant's website (any platform)                      TRYON AI (Next.js on Vercel)
 ┌───────────────────────────────┐   widget.js (CDN)   ┌──────────────────────────────────────┐
 │ product page                  │◀────────────────────│ /widget.js  (packages/widget build)  │
 │  ├ detect product (DOM, JSON) │   CORS, no cookies  │ /api/widget/v1/*   public widget API │
 │  ├ "Try it on" button         │────────────────────▶│ /api/v1/*          developer API     │
 │  └ modal (shadow DOM)         │                     │ /dashboard/*       merchant SaaS     │
 └───────────────────────────────┘                     │ /api/cron/cleanup  retention         │
                                                        └───────┬─────────────────┬────────────┘
                                                service role    │                 │ server only
                                                        ┌───────▼───────┐  ┌──────▼──────┐
                                                        │ Supabase      │  │ FASHN API   │
                                                        │ Postgres+RLS  │  │ (provider   │
                                                        │ Auth, Storage │  │  abstraction)│
                                                        └───────────────┘  └─────────────┘
```

## Repository layout

| Path | What lives there |
|---|---|
| `apps/web` | Next.js app: landing, auth, merchant dashboard, admin, widget API, developer API |
| `packages/widget` | Universal widget (vanilla TS + shadow DOM): product detection, button, modal, live camera. Built to `apps/web/public/widget.js` |
| `packages/types` | Domain types and zod schemas (product context, widget config, inputs) |
| `packages/config` | Plans, categories + category inference, image rules, env schema |
| `packages/ui` | Design tokens and base components for the dashboard |
| `services/integrations` | Site/secret keys, domain allow-list, ownership verification (SSRF-safe), session tokens, rate limits, widget config, snippets |
| `services/tryon-service` | Try-on orchestration (credits reserve/consume/release) using the page's product image |
| `services/ai-engine` | `TryOnProvider` interface + FASHN adapter |
| `services/billing` | Credit rules, subscription gating |
| `services/storage` | Buckets, safe paths, byte-level image validation |
| `integrations/shopify` | Shopify theme app extension (app embed, no Admin API scopes) |
| `integrations/woocommerce` | WordPress/WooCommerce plugin (zipped at build to `/downloads/tryon-ai-woocommerce.zip`) |
| `supabase` | Migrations, seed, RLS tests |

## Data model

```
auth.users 1─1 users 1─* merchant_accounts ─┬─* website_integrations ─┬─* integration_domains
                                            │                         ├─1 integration_settings
                                            │                         ├─* integration_api_keys
                                            │                         ├─* product_context_sessions (temporary, 24h)
                                            │                         ├─* tryon_sessions ─* tryon_jobs ─* tryon_results
                                            │                         └─* analytics_events
                                            ├─1 credit_balances ─* credit_transactions
                                            ├─* subscriptions *─1 plans
                                            ├─* usage_logs
                                            └─* audit_logs
ai_providers (config only, no secrets) · webhook_events (idempotent inbound webhooks)
```

* There are **no** stores, products, product images, variants, carts or orders tables.
* `product_context_sessions` holds what the widget detected on the page at try-on time and expires
  after 24 hours (`purge_expired()`); it is never a catalogue.
* `integration_domains`: one hostname can be verified by only one merchant (partial unique index);
  only the server can set `verified_at` (trigger guard).
* `website_integrations.public_site_key` is generated in Postgres and can't be chosen by the client.
* Plans limit the number of website integrations (`enforce_integration_limit` trigger).
* Every table has RLS; merchants only see their own rows; shopper results are not readable by merchants.

## Product detection (widget)

Highest priority first, field by field:

1. `TryOnAI.setProduct()` / `setProductDefaults()` from the merchant's code or our plugins
2. Merchant-configured CSS selectors (dashboard fallback for custom themes)
3. Shopify: theme product JSON, `ShopifyAnalytics.meta.product`, the `/cart/add` form's selected variant
4. WooCommerce: `variations_form` data, product title, gallery, `attribute_*` selects
5. schema.org `Product` / `ProductGroup` JSON-LD (incl. `@graph`, offers, `hasVariant`)
6. Open Graph (`og:type=product`, `product:price:*`)

Then the shopper's currently selected colour and size are read from the page's own inputs, and the
image of the matching variant is used. Detection runs again at click time so the context is current.
The category is inferred from the product type / schema category / name (EN + FR keywords), else the
merchant's default, else the AI model decides (`auto`).

## Widget API (public, called from merchants' pages)

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/widget/v1/config?key=` | site key + Origin on a registered domain | Widget settings. Unverified domain → 403 and triggers verification in the background |
| `POST /api/widget/v1/sessions?key=` | site key + verified Origin | Creates the temporary product context + try-on session, returns a session token |
| `POST /api/widget/v1/tryons` | session token (HMAC, bound to origin, 1 h) | Uploads the shopper photo (consent required), starts the AI job |
| `GET /api/widget/v1/tryons/:id` | session token | Polls; returns a signed result URL (30 min) |
| `POST /api/widget/v1/events` | site key + verified Origin | Analytics beacon |

Every request: key format check, integration active, merchant not suspended, Origin matches the
domain list, per-IP rate limits, per-website daily try-on cap, credits and subscription checks.
No cookies are used (`credentials: "omit"`).

## Developer API (server-to-server)

`POST /api/v1/tryons` and `GET /api/v1/tryons/:id` with `Authorization: Bearer sk_live_…`.
Secret keys are created in the dashboard, shown once, and stored as SHA-256 hashes; the product is
passed per request (`product.pageUrl` must be on a verified domain).

## Credits

* `available = balance − reserved`. A try-on **reserves** 1 credit, **consumes** it only when an image
  is produced, **releases** it on any failure. Settling is idempotent. Live camera previews are free.
* Successful try-ons write `usage_logs`. Ledger functions are executable only by the service role.

## Live camera

The live mode runs on the shopper's device: a mirrored camera preview with the product image as a
movable, resizable overlay, clearly labelled as a preview. It never calls the AI per frame and costs
no credits. "Capture" sends the frame through the normal photo try-on for a real AI render. Offered
for tops and dresses on Pro/Business plans. Body tracking (MediaPipe) is a later improvement.

## Privacy and security

* Shopper photos: consent recorded per session (`consent_at`, text version), stored in a private
  bucket, deleted after the merchant's retention window (1 h to 30 days, default 24 h) by the cron job.
  EXIF is stripped in the browser before upload. Merchants never see photos or results.
* Images are validated by magic bytes and dimensions on the server.
* Product images must be https; the AI provider fetches them directly from the merchant's site/CDN.
* Domain verification fetches only `https://<domain>/` with private-address blocking at connect time
  (no DNS-rebinding), a size cap, a timeout and at most 3 redirects.
* Secrets (service role, FASHN key, widget session secret, cron secret) live only in server env.
* The widget renders inside a shadow root, builds DOM with `textContent` (page data is never parsed
  as HTML), and injects only one button next to the merchant's Add to cart.

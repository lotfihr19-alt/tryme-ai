# Migration to the add-on architecture (5 December 2026)

The Phase 1 plan built TRYON AI as a store platform (stores, product catalogue, variants, share links,
orders). That direction is replaced: TRYON AI is an add-on installed on existing websites.

## What changed

| Removed (store-centric) | Replaced by |
|---|---|
| `stores`, `categories`, `products`, `product_images`, `product_variants` | `website_integrations`, `integration_domains`, `integration_settings`; product data detected on the page into temporary `product_context_sessions` |
| `orders` (internal) | Nothing: orders stay on the merchant's site. TRYON AI billing uses `subscriptions` + `credit_transactions` |
| `customer` role, customer accounts, `customer_photos` | Anonymous shoppers on merchants' sites, private `tryon-inputs` bucket with consent per session |
| Share links (`public_product`) | The widget on the merchant's own product page |
| `integrations` (generic) | `integration_api_keys` (hashed), `webhook_events` |
| `profiles`, `admin_logs`, `provider_configs`, `credit_wallets` | `users`, `audit_logs`, `ai_providers`, `credit_balances` |
| `apps/mobile` (shopper fitting-room app placeholder) | Shoppers use the widget on merchants' sites; no separate consumer app |
| Dashboard: Products, Add product, Try-on history, Store settings | Integrations, Installation, Widget, Categories, Usage & credits, Analytics, Billing, Account settings |

## What was kept

Auth (Supabase, middleware, role guard), the design system and UI components, the FASHN provider
layer, the credit ledger rules (reserve → consume/release, idempotent), image validation, plans and
prices, CI with database tests.

The Phase 1 migrations were never applied to a production database, so they were replaced rather than
migrated. If a database was created from Phase 1, reset it (`supabase db reset`) before applying these.

## Phased plan from here

| Phase | Scope | Status |
|---|---|---|
| A. Foundation | New data model + RLS, integration core (keys, domains, verification, tokens, limits), universal widget with detection and modal, widget API, developer API, dashboard (9 pages), Shopify app embed, WooCommerce plugin, retention job | **Done in this change** |
| B. Production hardening | Redis rate-limit store, FASHN webhooks instead of polling, CDN for widget.js, Sentry/logging, load test of the widget API | Next |
| C. Billing | Payment provider (after country availability check), plan changes, credit packs, invoices, `webhook_events` processing | Next |
| D. Shopify app listing | OAuth install flow, automatic site key setup in the app embed, App Store review | After B |
| E. Better live AR | Body tracking (MediaPipe Pose) to anchor garments, more categories as provider models allow | Later |
| F. Admin | Merchants, credits, providers, webhooks and audit log screens | Later |

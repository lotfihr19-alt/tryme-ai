# TRYON AI

AI virtual try-on **added to existing e-commerce websites**. Merchants install one script (or the
Shopify / WooCommerce plugin); a "Try it on" button appears on their product pages; shoppers see the
product on themselves without leaving the store. No new store, no catalogue to rebuild.

```html
<script src="https://cdn.tryonai.com/widget.js" data-site-key="PUBLIC_SITE_KEY" async></script>
```

* **Widget**: `packages/widget`, framework-independent, 13 KB gzipped, shadow DOM
* **Web + APIs**: Next.js 15 · React 19 · TypeScript · Tailwind v4
* **Data**: Supabase (Postgres + RLS, Auth, Storage)
* **AI**: FASHN behind a provider abstraction
* **Plugins**: `integrations/shopify` (theme app extension), `integrations/woocommerce`

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # see docs/SETUP.md
pnpm dev
```

* [Architecture](docs/ARCHITECTURE.md)
* [Setup and deployment](docs/SETUP.md)
* [Testing on a Converty shop](docs/CONVERTY.md)
* [Add-on migration and phased plan](docs/ADD-ON-MIGRATION.md)

## Ground rules

* The merchant's website is the source of truth. No stores, catalogues, carts or orders in TRYON AI.
* No fake AI output. Without a provider key the app says so.
* Secrets stay server-side. The site key is public; the widget only works on verified domains.
* Every table has RLS; merchants can never read another merchant's data or shoppers' photos.
* Credits are charged only for successful generations.

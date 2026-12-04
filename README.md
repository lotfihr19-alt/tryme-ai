# TRYME AI

AI virtual fitting room for online clothing sellers and their customers.
Merchants upload products; shoppers add one photo and see themselves wearing the piece.

* **Web**: Next.js 15 · React 19 · TypeScript · Tailwind v4 · shadcn-style UI · Lucide
* **Backend**: Next.js server actions and route handlers + modular `services/*`
* **Data**: Supabase (Postgres + RLS, Auth, Storage)
* **AI**: FASHN API behind a provider abstraction
* **Mobile**: Expo (scaffold)

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # fill in Supabase keys, see docs/SETUP.md
pnpm dev
```

* [Architecture](docs/ARCHITECTURE.md)
* [Setup and deployment](docs/SETUP.md)
* [Phase 1 report](docs/PHASE-1-REPORT.md)

## Ground rules

* No fake AI output. Without a provider key the app says so.
* Secrets stay server-side. Only the Supabase URL and anon key are public.
* Every table has RLS; merchants can never read another merchant's data.
* Credits are charged only for successful generations.

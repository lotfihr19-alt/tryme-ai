import { providerStatus } from "@tryme/ai-engine";
import { CATEGORY_META } from "@tryme/config";
import type { ProductCategory } from "@tryme/types";
import { Badge, Button, Card, EmptyState } from "@tryme/ui";
import { Check, Circle, Plus } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { SetupNotice } from "@/components/setup-notice";
import { getMyStore, requireRole } from "@/lib/auth";
import { fmtDate, fmtMoney, fmtNumber } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

interface Overview {
  total_products: number; active_products: number; tryon_sessions: number; successful_generations: number;
  failed_generations: number; credits_consumed: number; credits_available: number; unique_customers_30d: number;
  daily_sessions_14d: { day: string; count: number }[];
}

export default async function OverviewPage() {
  const me = await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  if (!store) return <EmptyState title="No store yet" body="Your account doesn't have a store. Contact support if this looks wrong." />;

  const supabase = await createSupabaseServerClient();
  const [{ data: ov, error }, { data: sub }, { data: recent }] = await Promise.all([
    supabase.rpc("store_overview", { p_store: store.id }),
    supabase.from("subscriptions").select("status, current_period_end, plans(name, monthly_credits)").eq("store_id", store.id).neq("status", "canceled").maybeSingle(),
    supabase.from("products").select("id, name, category, price, currency, status, created_at").eq("store_id", store.id).order("created_at", { ascending: false }).limit(5),
  ]);
  if (error) throw new Error(error.message);
  const o = ov as Overview;
  const ai = providerStatus(process.env);
  const max = Math.max(1, ...o.daily_sessions_14d.map((d) => d.count));
  const successRate = o.tryon_sessions ? Math.round((o.successful_generations / o.tryon_sessions) * 100) : null;
  const plan = sub?.plans as unknown as { name: string; monthly_credits: number } | null;

  const stats = [
    { label: "Total products", value: fmtNumber(o.total_products), sub: `${o.active_products} live` },
    { label: "Try-on sessions", value: fmtNumber(o.tryon_sessions), sub: "all time" },
    { label: "Successful generations", value: fmtNumber(o.successful_generations), sub: successRate === null ? "no sessions yet" : `${successRate}% success` },
    { label: "Credits consumed", value: fmtNumber(o.credits_consumed), sub: `${fmtNumber(o.credits_available)} available` },
    { label: "Customer engagement", value: fmtNumber(o.unique_customers_30d), sub: "unique shoppers, 30 days" },
  ];

  const checklist = [
    { done: o.total_products > 0, label: "Add your first product", href: "/dashboard/products/new" },
    { done: o.active_products > 0, label: "Publish a product (set it to Active)", href: "/dashboard/products" },
    { done: ai.configured, label: "Connect the AI try-on provider (admin)", href: undefined },
    { done: o.tryon_sessions > 0, label: "Get your first try-on", href: undefined },
  ];

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground">Hello {me.fullName.split(" ")[0] || "there"}</p>
          <h1 className="text-[clamp(34px,4vw,48px)]">{store.name}</h1>
        </div>
        <Button asChild variant="signal"><Link href="/dashboard/products/new"><Plus />Add product</Link></Button>
      </div>

      {!ai.configured ? (
        <div className="mt-6"><SetupNotice service="AI try-on">Shoppers can't generate try-ons yet: no FASHN API key is set on the server. Set <code>FASHN_API_KEY</code> (see docs/SETUP.md). No credits are used until it's connected.</SetupNotice></div>
      ) : null}

      <section aria-label="Key numbers" className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border bg-border lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="bg-card p-5 last:col-span-2 lg:last:col-span-1">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="mt-2 font-display text-4xl tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-2xl">Try-on sessions, last 14 days</h2>
            <span className="text-sm text-muted-foreground tabular-nums">{fmtNumber(o.daily_sessions_14d.reduce((a, d) => a + d.count, 0))} total</span>
          </div>
          <div className="mt-6 flex h-44 items-end gap-1.5" role="img" aria-label="Daily try-on sessions for the last 14 days">
            {o.daily_sessions_14d.map((d) => (
              <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${fmtDate(d.day)}: ${d.count}`}>
                <div className={`rounded-t-md ${d.count ? "bg-signal" : "bg-muted"}`} style={{ height: `${Math.max(3, (d.count / max) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>{fmtDate(o.daily_sessions_14d[0]!.day)}</span><span>Today</span>
          </div>
        </Card>

        <div className="grid content-start gap-6">
          <Card className="p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl">{plan?.name ?? "No plan"}</h2>
              {sub ? <Badge tone={sub.status === "active" ? "success" : sub.status === "trialing" ? "signal" : "warning"}>{sub.status === "trialing" ? "Trial" : sub.status.replace("_", " ")}</Badge> : null}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">
              {sub ? `${sub.status === "trialing" ? "Trial ends" : "Renews"} ${fmtDate(sub.current_period_end)}` : "Choose a plan to start generating try-ons."}
            </p>
            <p className="mt-4 font-display text-4xl tabular-nums">{fmtNumber(o.credits_available)}<span className="font-sans text-base text-muted-foreground"> credits left</span></p>
            <Button asChild variant="outline" size="sm" className="mt-4"><Link href="/dashboard/credits">Credits & plan</Link></Button>
          </Card>
          <Card className="p-6">
            <h2 className="text-2xl">Getting started</h2>
            <ul className="mt-4 space-y-3 text-[15px]">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-3">
                  {c.done ? <Check className="size-5 text-success" aria-label="Done" /> : <Circle className="size-5 text-muted-foreground" aria-label="To do" />}
                  {c.href && !c.done ? <Link className="underline-offset-4 hover:underline" href={c.href}>{c.label}</Link> : <span className={c.done ? "text-muted-foreground line-through" : ""}>{c.label}</span>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-2xl">Recent products</h2>
          <Link href="/dashboard/products" className="text-sm font-semibold underline-offset-4 hover:underline">All products</Link>
        </div>
        {recent && recent.length ? (
          <Card className="divide-y">
            {recent.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0"><p className="truncate font-semibold">{p.name}</p><p className="text-sm text-muted-foreground">{CATEGORY_META[p.category as ProductCategory].label}</p></div>
                <div className="flex items-center gap-4"><span className="tabular-nums">{fmtMoney(Number(p.price), p.currency)}</span><StatusBadge status={p.status} /></div>
              </div>
            ))}
          </Card>
        ) : (
          <EmptyState title="No products yet" body="Add a product with a clear photo on a plain background. It becomes try-on ready once it's active." action={<Button asChild><Link href="/dashboard/products/new">Add your first product</Link></Button>} />
        )}
      </section>
    </div>
  );
}

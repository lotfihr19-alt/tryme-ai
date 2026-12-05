import { Card, EmptyState } from "@tryme/ui";
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { SitePicker } from "@/components/dashboard/site-picker";
import { SetupNotice } from "@/components/setup-notice";
import { requireMerchant } from "@/lib/auth";
import { fmtNumber } from "@/lib/format";
import { listIntegrations } from "@/lib/integrations";
import { getPlanFeatures } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Analytics" };

interface Analytics {
  funnel: Record<string, number>;
  top_products: { name: string; tryons: number; attempts: number }[];
  by_integration: { id: string; name: string; tryons: number }[];
  live_ar_sessions: number;
}

const STEPS: [string, string][] = [
  ["product_detected", "Product pages viewed"], ["button_shown", "Try-On button shown"], ["button_clicked", "Button clicked"],
  ["tryon_started", "Try-ons started"], ["tryon_succeeded", "Try-ons completed"], ["return_to_product", "Went back to the product"],
];

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ site?: string; days?: string }> }) {
  const { merchant } = await requireMerchant();
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const [sites, plan] = await Promise.all([listIntegrations(merchant.id), getPlanFeatures(merchant.id)]);
  const site = sites.find((s) => s.id === sp.site) ?? null;
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("merchant_analytics", { p_merchant: merchant.id, p_integration: site?.id ?? null, p_days: days });
  if (error) throw new Error(error.message);
  const a = data as Analytics;
  const top = Math.max(1, ...STEPS.map(([k]) => a.funnel[k] ?? 0));
  const clicks = a.funnel.button_clicked ?? 0, shown = a.funnel.button_shown ?? 0, done = a.funnel.tryon_succeeded ?? 0;

  return (
    <>
      <PageHeader title="Analytics" lead="How shoppers use try-on on your websites. Sales and orders stay in your store's own analytics.">
        <SitePicker sites={[{ id: "", name: "All websites" }, ...sites.map((s) => ({ id: s.id, name: s.name }))]} current={site?.id ?? ""} />
        <nav className="flex gap-1 text-sm" aria-label="Period">
          {[7, 30, 90].map((d) => <Link key={d} href={`?days=${d}${site ? `&site=${site.id}` : ""}`} aria-current={d === days ? "page" : undefined} className={`rounded-full px-3 py-1.5 ${d === days ? "bg-foreground text-background" : "hover:bg-muted"}`}>{d} days</Link>)}
        </nav>
      </PageHeader>
      {!plan.analytics ? <div className="mb-6"><SetupNotice service="Full analytics">Your plan shows the basic funnel. Pro and Business add per-product and per-website breakdowns.</SetupNotice></div> : null}

      <div className="grid gap-px overflow-hidden rounded-[var(--radius)] border bg-border sm:grid-cols-3">
        {([["Click rate", shown ? `${Math.round((clicks / shown) * 100)}%` : "—", "of shoppers who saw the button"],
           ["Completion rate", clicks ? `${Math.round((done / clicks) * 100)}%` : "—", "of clicks ended with a try-on"],
           ["Live camera sessions", fmtNumber(a.live_ar_sessions), `last ${days} days`]] as const).map(([l, v, s]) => (
          <div key={l} className="bg-card p-5"><p className="text-sm text-muted-foreground">{l}</p><p className="mt-2 font-display text-4xl tabular-nums">{v}</p><p className="mt-1 text-xs text-muted-foreground">{s}</p></div>
        ))}
      </div>

      <Card className="mt-6 p-6">
        <h2 className="text-2xl">Try-on funnel</h2>
        <ul className="mt-5 grid gap-3">
          {STEPS.map(([k, label]) => {
            const n = a.funnel[k] ?? 0;
            return (
              <li key={k} className="grid grid-cols-[minmax(0,220px)_minmax(0,1fr)_64px] items-center gap-3 text-sm">
                <span>{label}</span>
                <span className="h-3 rounded-full bg-muted"><span className="block h-3 rounded-full bg-signal" style={{ width: `${(n / top) * 100}%` }} /></span>
                <span className="text-right tabular-nums">{fmtNumber(n)}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      {plan.analytics ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card className="p-6">
            <h2 className="text-2xl">Most tried-on products</h2>
            {a.top_products.length ? (
              <table className="mt-4 w-full text-left text-[15px]"><thead className="text-sm text-muted-foreground"><tr><th className="py-2 font-medium">Product (name on your page)</th><th className="py-2 text-right font-medium">Try-ons</th></tr></thead>
                <tbody className="divide-y">{a.top_products.map((p) => <tr key={p.name}><td className="py-2.5">{p.name}</td><td className="py-2.5 text-right tabular-nums">{p.tryons}</td></tr>)}</tbody></table>
            ) : <EmptyState className="mt-4" title="No try-ons in this period" />}
          </Card>
          <Card className="p-6">
            <h2 className="text-2xl">By website</h2>
            <ul className="mt-4 divide-y text-[15px]">{a.by_integration.map((w) => <li key={w.id} className="flex justify-between py-2.5"><span>{w.name}</span><span className="tabular-nums">{fmtNumber(w.tryons)}</span></li>)}</ul>
          </Card>
        </div>
      ) : null}
    </>
  );
}

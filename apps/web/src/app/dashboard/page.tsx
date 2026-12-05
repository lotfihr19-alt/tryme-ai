import { providerStatus } from "@tryme/ai-engine";
import { Badge, Button, Card } from "@tryme/ui";
import { ArrowRight, Check, Circle, Plus } from "lucide-react";
import Link from "next/link";
import { SetupNotice } from "@/components/setup-notice";
import { requireMerchant } from "@/lib/auth";
import { fmtDate, fmtNumber } from "@/lib/format";
import { installState, listIntegrations } from "@/lib/integrations";
import { getPlanFeatures } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Overview" };

interface Overview {
  integrations: number; active_integrations: number; verified_domains: number; installed: boolean;
  tryon_sessions_30d: number; successful_30d: number; failed_30d: number; tryons_all_time: number;
  credits_consumed: number; credits_available: number; unique_shoppers_30d: number;
  daily_tryons_14d: { day: string; count: number }[];
}

export default async function OverviewPage() {
  const { me, merchant } = await requireMerchant();
  const supabase = await createSupabaseServerClient();
  const [{ data, error }, sites, plan] = await Promise.all([
    supabase.rpc("merchant_overview", { p_merchant: merchant.id }), listIntegrations(merchant.id), getPlanFeatures(merchant.id),
  ]);
  if (error) throw new Error(error.message);
  const o = data as Overview;
  const ai = providerStatus(process.env);
  const max = Math.max(1, ...o.daily_tryons_14d.map((d) => d.count));
  const attempts = o.successful_30d + o.failed_30d;
  const first = sites[0];

  const checklist = [
    { done: o.integrations > 0, label: "Connect your website", href: "/dashboard/integrations" },
    { done: o.installed, label: "Install the snippet or plugin", href: first ? `/dashboard/install?site=${first.id}` : "/dashboard/integrations" },
    { done: o.verified_domains > 0, label: "Domain verified (automatic after install)", href: first ? `/dashboard/integrations/${first.id}` : undefined },
    { done: o.tryons_all_time > 0, label: "First shopper try-on", href: undefined },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground">Hello {me.fullName.split(" ")[0] || "there"}</p>
          <h1 className="text-[clamp(32px,4vw,44px)]">{merchant.company_name}</h1>
        </div>
        <Button asChild variant="signal"><Link href="/dashboard/integrations"><Plus />Connect a website</Link></Button>
      </div>

      {!ai.configured ? (
        <div className="mt-6"><SetupNotice service="AI try-on">The AI provider isn't configured on the server yet (<code>FASHN_API_KEY</code>), so shoppers can't generate photo try-ons. No credits are used until it's connected.</SetupNotice></div>
      ) : null}

      <section aria-label="Key numbers" className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius)] border bg-border lg:grid-cols-4">
        {[
          { label: "Websites live", value: `${o.active_integrations}/${o.integrations}`, sub: `${o.verified_domains} verified domain${o.verified_domains === 1 ? "" : "s"}` },
          { label: "Try-ons, 30 days", value: fmtNumber(o.successful_30d), sub: attempts ? `${Math.round((o.successful_30d / attempts) * 100)}% success` : "none yet" },
          { label: "Shoppers, 30 days", value: fmtNumber(o.unique_shoppers_30d), sub: `${fmtNumber(o.tryon_sessions_30d)} sessions` },
          { label: "Credits left", value: fmtNumber(o.credits_available), sub: `${fmtNumber(o.credits_consumed)} used all time` },
        ].map((s) => (
          <div key={s.label} className="bg-card p-5">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="mt-2 font-display text-4xl tabular-nums">{s.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{s.sub}</p>
          </div>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-2xl">Completed try-ons, last 14 days</h2>
            <Link href="/dashboard/analytics" className="text-sm font-semibold underline-offset-4 hover:underline">Analytics</Link>
          </div>
          <div className="mt-6 flex h-44 items-end gap-1.5" role="img" aria-label="Completed try-ons per day for the last 14 days">
            {o.daily_tryons_14d.map((d) => (
              <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${fmtDate(d.day)}: ${d.count}`}>
                <div className={`rounded-t-md ${d.count ? "bg-signal" : "bg-muted"}`} style={{ height: `${Math.max(3, (d.count / max) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted-foreground"><span>{fmtDate(o.daily_tryons_14d[0]!.day)}</span><span>Today</span></div>
        </Card>
        <div className="grid content-start gap-6">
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
          <Card className="p-6">
            <div className="flex items-center justify-between"><h2 className="text-2xl">{plan.planName}</h2>{plan.status ? <Badge tone={plan.status === "active" ? "success" : "signal"}>{plan.status === "trialing" ? "Trial" : plan.status}</Badge> : null}</div>
            <p className="mt-2 text-sm text-muted-foreground">{plan.periodEnd ? `${plan.status === "trialing" ? "Trial ends" : "Renews"} ${fmtDate(plan.periodEnd)}` : "Choose a plan to keep try-on running."}</p>
            <Button asChild variant="outline" size="sm" className="mt-4"><Link href="/dashboard/usage">Usage & credits</Link></Button>
          </Card>
        </div>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 text-2xl">Your websites</h2>
        {sites.length ? (
          <Card className="divide-y">
            {sites.map((s) => {
              const st = installState(s);
              return (
                <Link key={s.id} href={`/dashboard/integrations/${s.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-muted/50">
                  <div className="min-w-0"><p className="truncate font-semibold">{s.name}</p><p className="text-sm text-muted-foreground">{s.integration_domains.map((d) => d.hostname).join(", ")}</p></div>
                  <div className="flex items-center gap-3"><Badge tone={st.tone}>{st.label}</Badge><ArrowRight className="size-4" aria-hidden /></div>
                </Link>
              );
            })}
          </Card>
        ) : (
          <Card className="p-6 text-[15px]">
            <p>Connect the store you already run. TRYON AI reads products from your pages: there's nothing to upload.</p>
            <Button asChild className="mt-4"><Link href="/dashboard/integrations">Connect a website</Link></Button>
          </Card>
        )}
      </section>
    </>
  );
}

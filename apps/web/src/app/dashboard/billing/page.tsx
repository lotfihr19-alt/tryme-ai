import { formatPrice } from "@tryme/billing";
import { Badge, Card } from "@tryme/ui";
import { Check } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { SetupNotice } from "@/components/setup-notice";
import { requireMerchant } from "@/lib/auth";
import { fmtDate, fmtNumber } from "@/lib/format";
import { listIntegrations } from "@/lib/integrations";
import { getPlanFeatures } from "@/lib/plan";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Subscription and billing" };

export default async function BillingPage() {
  const { merchant } = await requireMerchant();
  const supabase = await createSupabaseServerClient();
  const [plan, sites, { data: plans }] = await Promise.all([
    getPlanFeatures(merchant.id), listIntegrations(merchant.id),
    supabase.from("plans").select("id, name, price_monthly_cents, price_yearly_cents, currency, monthly_credits, max_integrations, features").eq("is_active", true).order("sort_order"),
  ]);
  return (
    <>
      <PageHeader title="Subscription and billing" lead="Your TRYON AI subscription only. Your store's own payments, orders and checkout are not affected." />
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div>
          <p className="text-sm text-muted-foreground">Current plan</p>
          <p className="mt-1 font-display text-4xl">{plan.planName}</p>
          <p className="mt-2 text-sm text-muted-foreground">{sites.length} of {plan.maxIntegrations} website{plan.maxIntegrations === 1 ? "" : "s"} used{plan.periodEnd ? ` · ${plan.status === "trialing" ? "trial ends" : "renews"} ${fmtDate(plan.periodEnd)}` : ""}</p>
        </div>
        {plan.status ? <Badge tone={plan.status === "active" ? "success" : plan.status === "trialing" ? "signal" : "warning"}>{plan.status === "trialing" ? "Trial" : plan.status.replace("_", " ")}</Badge> : null}
      </Card>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {plans?.map((p) => {
          const f = p.features as Record<string, boolean>;
          return (
            <Card key={p.id} className={`flex flex-col p-6 ${p.id === plan.planId ? "border-signal" : ""}`}>
              <div className="flex items-center justify-between"><h2 className="text-2xl">{p.name}</h2>{p.id === plan.planId ? <Badge tone="signal">Current</Badge> : null}</div>
              <p className="mt-3 font-display text-4xl">{formatPrice(p.price_monthly_cents, p.currency)}<span className="font-sans text-sm text-muted-foreground"> / month</span></p>
              {p.price_yearly_cents ? <p className="text-xs text-muted-foreground">or {formatPrice(p.price_yearly_cents, p.currency)} / year</p> : null}
              <ul className="mt-4 grid gap-2 text-sm">
                {[`${fmtNumber(p.monthly_credits)} try-on credits a month`, p.max_integrations === 1 ? "1 website" : `Up to ${p.max_integrations} websites`,
                  f.live_ar && "Live camera try-on", f.analytics && "Full analytics", f.api && "Developer API", f.remove_branding && "Remove branding"]
                  .filter(Boolean).map((x) => <li key={String(x)} className="flex gap-2"><Check className="mt-0.5 size-4 text-signal" aria-hidden />{x}</li>)}
              </ul>
            </Card>
          );
        })}
      </div>
      <div className="mt-6"><SetupNotice service="Payments">Plan changes and extra credit packs open once the payment provider is connected (next phase). Contact support to change plan meanwhile.</SetupNotice></div>
    </>
  );
}

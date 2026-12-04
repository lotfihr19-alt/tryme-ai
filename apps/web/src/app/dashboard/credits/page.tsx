import { formatPrice } from "@tryme/billing";
import { Badge, Card, EmptyState } from "@tryme/ui";
import { SetupNotice } from "@/components/setup-notice";
import { getMyStore, requireRole } from "@/lib/auth";
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Credits & plan" };

const TX_LABEL: Record<string, string> = {
  grant: "Credits added", purchase: "Purchase", reserve: "Reserved for try-on", release: "Returned (try-on failed)",
  consume: "Try-on generated", admin_adjustment: "Adjustment", expire: "Expired",
};

export default async function CreditsPage() {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  const supabase = await createSupabaseServerClient();
  const [{ data: wallet }, { data: sub }, { data: plans }, { data: txs }] = await Promise.all([
    supabase.from("credit_wallets").select("balance, reserved, lifetime_consumed").eq("store_id", store!.id).maybeSingle(),
    supabase.from("subscriptions").select("plan_id, status, current_period_end").eq("store_id", store!.id).neq("status", "canceled").maybeSingle(),
    supabase.from("plans").select("id, name, price_monthly_cents, currency, monthly_credits, max_stores").eq("is_active", true).order("sort_order"),
    supabase.from("credit_transactions").select("id, type, amount, balance_after, note, created_at").eq("store_id", store!.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const available = wallet ? wallet.balance - wallet.reserved : 0;

  return (
    <div className="mx-auto max-w-[1180px]">
      <h1 className="text-[clamp(34px,4vw,48px)]">Credits & plan</h1>
      <div className="mt-8 grid gap-6 md:grid-cols-3">
        <Card className="p-6"><p className="text-sm text-muted-foreground">Available credits</p><p className="mt-2 font-display text-5xl tabular-nums">{fmtNumber(available)}</p><p className="mt-1 text-xs text-muted-foreground">{wallet?.reserved ? `${wallet.reserved} reserved for running try-ons` : "1 credit = 1 successful image"}</p></Card>
        <Card className="p-6"><p className="text-sm text-muted-foreground">Used all time</p><p className="mt-2 font-display text-5xl tabular-nums">{fmtNumber(wallet?.lifetime_consumed ?? 0)}</p><p className="mt-1 text-xs text-muted-foreground">Failed try-ons are never charged</p></Card>
        <Card className="p-6"><p className="text-sm text-muted-foreground">Subscription</p><p className="mt-2 font-display text-3xl">{plans?.find((p) => p.id === sub?.plan_id)?.name ?? "None"}</p>
          {sub ? <p className="mt-2 flex flex-wrap items-center gap-2 text-sm"><Badge tone={sub.status === "active" ? "success" : "signal"}>{sub.status === "trialing" ? "Trial" : sub.status}</Badge><span className="text-muted-foreground">until {fmtDate(sub.current_period_end)}</span></p> : null}
        </Card>
      </div>

      <h2 className="mt-12 text-3xl">Plans</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {plans?.map((p) => (
          <Card key={p.id} className={`p-6 ${p.id === sub?.plan_id ? "border-signal" : ""}`}>
            <div className="flex items-center justify-between"><h3 className="text-2xl">{p.name}</h3>{p.id === sub?.plan_id ? <Badge tone="signal">Current</Badge> : null}</div>
            <p className="mt-3 font-display text-4xl">{formatPrice(p.price_monthly_cents, p.currency)}<span className="font-sans text-sm text-muted-foreground"> / month</span></p>
            <p className="mt-2 text-sm text-muted-foreground">{fmtNumber(p.monthly_credits)} credits · {p.max_stores === 1 ? "1 store" : `${p.max_stores} stores`}</p>
          </Card>
        ))}
      </div>
      <div className="mt-4"><SetupNotice service="Payments">Plan changes and credit purchases arrive with payment integration (Phase 5). The provider will be chosen after checking availability in your country.</SetupNotice></div>

      <h2 className="mt-12 text-3xl">Credit history</h2>
      {!txs?.length ? <EmptyState className="mt-4" title="No credit activity yet" /> : (
        <Card className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-[15px]">
            <thead className="border-b text-sm text-muted-foreground"><tr><th className="px-5 py-3 font-medium">Date</th><th className="px-3 py-3 font-medium">Activity</th><th className="px-3 py-3 text-right font-medium">Change</th><th className="px-5 py-3 text-right font-medium">Balance</th></tr></thead>
            <tbody className="divide-y">
              {txs.map((t) => (
                <tr key={t.id}>
                  <td className="px-5 py-3 whitespace-nowrap">{fmtDateTime(t.created_at)}</td>
                  <td className="px-3 py-3">{TX_LABEL[t.type] ?? t.type}{t.note ? <span className="text-muted-foreground"> · {t.note}</span> : null}</td>
                  <td className={`px-3 py-3 text-right tabular-nums ${t.type === "reserve" || t.type === "release" ? "text-muted-foreground" : t.amount > 0 ? "text-success" : ""}`}>{t.type === "reserve" ? `(${t.amount})` : t.type === "release" ? `(−${t.amount})` : `${t.amount > 0 ? "+" : ""}${t.amount}`}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{t.balance_after}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

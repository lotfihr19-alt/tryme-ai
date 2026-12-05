import { Card, EmptyState } from "@tryme/ui";
import { PageHeader } from "@/components/dashboard/page-header";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { requireMerchant } from "@/lib/auth";
import { fmtDateTime, fmtNumber } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Usage and credits" };

const TX_LABEL: Record<string, string> = {
  grant: "Credits added", purchase: "Purchase", reserve: "Reserved for try-on", release: "Returned (try-on failed)",
  consume: "Try-on generated", admin_adjustment: "Adjustment", expire: "Expired",
};

export default async function UsagePage() {
  const { merchant } = await requireMerchant();
  const supabase = await createSupabaseServerClient();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [{ data: bal }, { data: txs }, { data: jobs }, { data: usage }] = await Promise.all([
    supabase.from("credit_balances").select("balance, reserved, lifetime_consumed").eq("merchant_id", merchant.id).maybeSingle(),
    supabase.from("credit_transactions").select("id, type, amount, balance_after, note, created_at").eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("tryon_jobs").select("id, status, source, product_name, credits_charged, error_code, created_at, website_integrations(name)").eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("usage_logs").select("kind, quantity, credits").eq("merchant_id", merchant.id).gte("created_at", monthStart.toISOString()).limit(10000),
  ]);
  const available = bal ? bal.balance - bal.reserved : 0;
  const sum = (k: string, f: "quantity" | "credits") => (usage ?? []).filter((u) => u.kind === k).reduce((a, u) => a + u[f], 0);

  return (
    <>
      <PageHeader title="Usage and credits" lead="1 credit = 1 successful AI photo try-on. Failed try-ons are never charged. Live camera previews are free." />
      <div className="grid gap-px overflow-hidden rounded-[var(--radius)] border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {([
          ["Available credits", fmtNumber(available), bal?.reserved ? `${bal.reserved} reserved for running try-ons` : "ready to use"],
          ["Photo try-ons this month", fmtNumber(sum("photo_tryon", "quantity")), `${fmtNumber(sum("photo_tryon", "credits"))} credits`],
          ["Live camera sessions this month", fmtNumber(sum("live_ar_session", "quantity")), "no credits"],
          ["Used all time", fmtNumber(bal?.lifetime_consumed ?? 0), "credits"],
        ] as const).map(([l, v, sub]) => (
          <div key={l} className="bg-card p-5"><p className="text-sm text-muted-foreground">{l}</p><p className="mt-2 font-display text-4xl tabular-nums">{v}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>
        ))}
      </div>

      <h2 className="mt-12 text-3xl">Recent try-ons</h2>
      <p className="mt-1 text-sm text-muted-foreground">Shopper photos and results are private to the shopper and never shown here.</p>
      {!jobs?.length ? <EmptyState className="mt-4" title="No try-ons yet" body="They appear here once shoppers use the button on your website." /> : (
        <Card className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-[15px]">
            <thead className="border-b text-sm text-muted-foreground"><tr><th className="px-5 py-3 font-medium">When</th><th className="px-3 py-3 font-medium">Product (from your page)</th><th className="px-3 py-3 font-medium">Website</th><th className="px-3 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Credits</th></tr></thead>
            <tbody className="divide-y">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-5 py-3 whitespace-nowrap">{fmtDateTime(j.created_at)}</td>
                  <td className="px-3 py-3">{j.product_name}</td>
                  <td className="px-3 py-3">{(j.website_integrations as unknown as { name: string } | null)?.name ?? "—"}{j.source === "api" ? " · API" : ""}</td>
                  <td className="px-3 py-3"><StatusBadge status={j.status} />{j.error_code ? <span className="ml-2 text-xs text-muted-foreground">{j.error_code}</span> : null}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{j.credits_charged}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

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
    </>
  );
}

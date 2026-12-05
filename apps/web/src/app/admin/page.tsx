import { providerStatus } from "@tryme/ai-engine";
import { Card, Logo } from "@tryme/ui";
import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { fmtNumber } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  await requireRole("super_admin");
  const supabase = await createSupabaseServerClient();
  const count = async (t: string) => (await supabase.from(t).select("*", { count: "exact", head: true })).count ?? 0;
  const [merchants, integrations, sessions, jobs] = await Promise.all([count("merchant_accounts"), count("website_integrations"), count("tryon_sessions"), count("tryon_jobs")]);
  const ai = providerStatus(process.env);
  return (
    <div className="gutter py-6">
      <div className="mx-auto flex max-w-[1180px] items-center justify-between"><Logo /><Link className="text-sm underline" href="/dashboard">Merchant view</Link></div>
      <main className="mx-auto mt-10 max-w-[1180px]">
        <h1 className="text-5xl">Platform overview</h1>
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-5">
          {[["Merchants", merchants], ["Website integrations", integrations], ["Try-on sessions", sessions], ["Try-on jobs", jobs]].map(([l, v]) => (
            <Card key={l as string} className="p-5"><p className="text-sm text-muted-foreground">{l}</p><p className="mt-2 font-display text-4xl tabular-nums">{fmtNumber(v as number)}</p></Card>
          ))}
          <Card className="p-5"><p className="text-sm text-muted-foreground">AI provider</p><p className="mt-2 font-display text-2xl">{ai.configured ? "FASHN connected" : "Not configured"}</p></Card>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">Full admin tools (merchants, credits, providers, webhooks, audit logs) arrive in a later phase.</p>
      </main>
    </div>
  );
}

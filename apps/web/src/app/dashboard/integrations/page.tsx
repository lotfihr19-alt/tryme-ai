import { Badge, Button, Card, EmptyState } from "@tryme/ui";
import { ArrowRight, Check, Circle } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { requireMerchant } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { PLATFORM_LABEL, installState, listIntegrations } from "@/lib/integrations";
import { createIntegrationAction } from "./actions";
import { NewIntegrationForm } from "./forms";

export const metadata = { title: "Website integrations" };

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const { merchant } = await requireMerchant();
  const { welcome } = await searchParams;
  const sites = await listIntegrations(merchant.id);
  return (
    <>
      <PageHeader title="My website integrations" lead="Each integration is one of your existing online stores. TRYON AI adds the try-on button there; your products, cart and checkout stay on your website." />
      {welcome && !sites.length ? <p role="status" className="mb-6 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Welcome! Add the website where you sell, and we'll give you the install code.</p> : null}

      {sites.length ? (
        <div className="grid gap-4">
          {sites.map((s) => {
            const st = installState(s);
            const primary = s.integration_domains.find((d) => d.is_primary) ?? s.integration_domains[0];
            return (
              <Card key={s.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl">{s.name}</h2><Badge tone={st.tone}>{st.label}</Badge></div>
                    <p className="mt-1 text-sm text-muted-foreground">{PLATFORM_LABEL[s.platform]} · {primary?.hostname ?? "no domain"}{s.integration_domains.length > 1 ? ` +${s.integration_domains.length - 1}` : ""}
                      {s.last_seen_at ? ` · widget last seen ${fmtDateTime(s.last_seen_at)}` : ""}</p>
                  </div>
                  <div className="flex gap-2">
                    {!st.done.installed || !st.done.verified ? <Button asChild variant="signal" size="sm"><Link href={`/dashboard/install?site=${s.id}`}>Install</Link></Button> : null}
                    <Button asChild variant="outline" size="sm"><Link href={`/dashboard/integrations/${s.id}`}>Manage <ArrowRight /></Link></Button>
                  </div>
                </div>
                <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  {([["Domain registered", st.done.domain], ["Snippet or plugin installed", st.done.installed], ["Domain verified", st.done.verified]] as const).map(([l, d]) => (
                    <li key={l} className="flex items-center gap-1.5">{d ? <Check className="size-4 text-success" aria-label="Done" /> : <Circle className="size-4 text-muted-foreground" aria-label="To do" />}<span className={d ? "" : "text-muted-foreground"}>{l}</span></li>
                  ))}
                </ol>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No websites connected yet" body="Connect the store you already have. You won't need to re-create products: TRYON AI reads them from your product pages." />
      )}

      <Card className="mt-8 p-6">
        <h2 className="text-2xl">Connect a website</h2>
        <p className="mt-1 mb-5 text-sm text-muted-foreground">An existing store on Shopify, WooCommerce or any other platform. You can add more domains (e.g. country sites) later.</p>
        <NewIntegrationForm action={createIntegrationAction} />
      </Card>
    </>
  );
}

import { dnsTxtValue, metaTagSnippet } from "@tryme/integrations";
import { Badge, Button, Card, Input, Label } from "@tryme/ui";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyField } from "@/components/dashboard/copy-field";
import { PageHeader } from "@/components/dashboard/page-header";
import { requireMerchant } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { PLATFORM_LABEL, installState, listIntegrations } from "@/lib/integrations";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  addDomainAction, createApiKeyAction, deleteIntegrationAction, removeDomainAction, renameIntegrationAction, revokeApiKeyAction,
  rotateSiteKeyAction, setStatusAction, verifyDomainAction,
} from "../actions";
import { AddDomainForm, NewApiKeyForm, VerifyButton } from "../forms";

export const metadata = { title: "Manage website" };

const METHOD: Record<string, string> = { html_snippet: "installed snippet", meta_tag: "meta tag", dns_txt: "DNS record", platform_app: "platform app", manual: "manual approval" };

export default async function IntegrationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { merchant } = await requireMerchant();
  const site = (await listIntegrations(merchant.id)).find((s) => s.id === id);
  if (!site) notFound();
  const supabase = await createSupabaseServerClient();
  const { data: keys } = await supabase.from("integration_api_keys").select("id, name, key_prefix, last_used_at, revoked_at, created_at").eq("integration_id", id).order("created_at", { ascending: false });
  const st = installState(site);

  return (
    <>
      <PageHeader title={site.name} lead={`${PLATFORM_LABEL[site.platform]} · an existing website connected to TRYON AI`}>
        <Badge tone={st.tone}>{st.label}</Badge>
        <Button asChild variant="signal" size="sm"><Link href={`/dashboard/install?site=${id}`}>Installation</Link></Button>
      </PageHeader>

      <div className="grid gap-6">
        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Public site key</h2>
          <p className="text-sm text-muted-foreground">Goes in the snippet on your website. It's public by design: the widget only works on your verified domains below.</p>
          <CopyField value={site.public_site_key} />
          <form action={rotateSiteKeyAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="integrationId" value={id} />
            <Button type="submit" variant="ghost" size="sm">Generate a new key</Button>
            <span className="text-xs text-muted-foreground">The current snippet stops working until you replace the key on your website.</span>
          </form>
        </Card>

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Domains</h2>
          <p className="text-sm text-muted-foreground">The widget loads only on these domains, and try-ons (which use credits) only on verified ones.
            Installing the snippet verifies the domain automatically on the first page view. You can also verify with a meta tag or DNS record.</p>
          <ul className="divide-y rounded-xl border">
            {site.integration_domains.map((d) => (
              <li key={d.id} className="grid gap-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{d.hostname}</span>
                    {d.include_subdomains ? <Badge>+ subdomains</Badge> : <Badge>+ www</Badge>}
                    {d.verified_at ? <Badge tone="success">Verified via {METHOD[d.verification_method ?? ""] ?? "check"}</Badge> : <Badge tone="warning">Not verified</Badge>}
                  </div>
                  <form action={removeDomainAction}>
                    <input type="hidden" name="integrationId" value={id} /><input type="hidden" name="domainId" value={d.id} />
                    <Button type="submit" variant="ghost" size="sm">Remove</Button>
                  </form>
                </div>
                {!d.verified_at ? (
                  <div className="grid gap-3 rounded-xl bg-muted/60 p-4 text-sm">
                    {d.last_check_error ? <p className="text-danger">Last check {d.last_check_at ? fmtDateTime(d.last_check_at) : ""}: {d.last_check_error}</p> : null}
                    <p><b>Option 1:</b> install the snippet (see <Link className="underline" href={`/dashboard/install?site=${id}`}>Installation</Link>) and press Verify.</p>
                    <CopyField label="Option 2: add this tag inside <head>" value={metaTagSnippet(d.verification_token)} />
                    <CopyField label={`Option 3: add a DNS TXT record on ${d.hostname}`} value={dnsTxtValue(d.verification_token)} />
                    <VerifyButton action={verifyDomainAction} integrationId={id} domainId={d.id} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          <AddDomainForm action={addDomainAction} integrationId={id} />
        </Card>

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Server API keys</h2>
          <p className="text-sm text-muted-foreground">For the developer API (custom or headless storefronts calling TRYON AI from their back end). Not needed for the snippet or plugins.</p>
          {keys?.length ? (
            <ul className="divide-y rounded-xl border text-sm">
              {keys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div><span className="font-semibold">{k.name}</span> <code className="text-muted-foreground">{k.key_prefix}…</code>
                    <span className="ml-2 text-xs text-muted-foreground">{k.revoked_at ? "revoked" : k.last_used_at ? `used ${fmtDateTime(k.last_used_at)}` : "never used"}</span></div>
                  {!k.revoked_at ? (
                    <form action={revokeApiKeyAction}><input type="hidden" name="integrationId" value={id} /><input type="hidden" name="keyId" value={k.id} /><Button type="submit" variant="ghost" size="sm">Revoke</Button></form>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <NewApiKeyForm action={createApiKeyAction} integrationId={id} />
        </Card>

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Settings</h2>
          <form action={renameIntegrationAction} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="integrationId" value={id} />
            <div className="min-w-56 flex-1"><Label htmlFor="name">Name</Label><Input id="name" name="name" defaultValue={site.name} /></div>
            <Button type="submit" variant="outline">Rename</Button>
          </form>
          <form action={setStatusAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="integrationId" value={id} />
            <input type="hidden" name="status" value={site.status === "paused" ? "active" : "paused"} />
            <Button type="submit" variant="outline">{site.status === "paused" ? "Resume try-on on this website" : "Pause try-on on this website"}</Button>
            <span className="text-sm text-muted-foreground">Pausing hides the button without uninstalling anything.</span>
          </form>
          <form action={deleteIntegrationAction} className="flex flex-wrap items-end gap-3 border-t pt-4">
            <input type="hidden" name="integrationId" value={id} />
            <div><Label htmlFor="confirm">Type “delete” to remove this integration</Label><Input id="confirm" name="confirm" autoComplete="off" /></div>
            <Button type="submit" variant="ghost" className="text-danger">Delete integration</Button>
          </form>
        </Card>
      </div>
    </>
  );
}

import { Button, EmptyState } from "@tryme/ui";
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { SitePicker } from "@/components/dashboard/site-picker";
import { requireMerchant } from "@/lib/auth";
import { getSettings, listIntegrations, pickIntegration } from "@/lib/integrations";
import { getPlanFeatures } from "@/lib/plan";
import { updateWidgetAction } from "./actions";
import { WidgetForm } from "./widget-form";

export const metadata = { title: "Widget customization" };

export default async function WidgetPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { merchant } = await requireMerchant();
  const sites = await listIntegrations(merchant.id);
  const site = pickIntegration(sites, (await searchParams).site);
  if (!site) return (<><PageHeader title="Widget customization" /><EmptyState title="Connect a website first" action={<Button asChild><Link href="/dashboard/integrations">Add website</Link></Button>} /></>);
  const [settings, plan] = await Promise.all([getSettings(site.id), getPlanFeatures(merchant.id)]);
  return (
    <>
      <PageHeader title="Widget customization" lead="How the Try-On button and window look on your website. Your theme, cart and checkout are untouched.">
        <SitePicker sites={sites.map((s) => ({ id: s.id, name: s.name }))} current={site.id} />
      </PageHeader>
      {settings ? <WidgetForm key={site.id} integrationId={site.id} s={settings} liveArAllowed={plan.liveAr} brandingRemovable={plan.removeBranding} action={updateWidgetAction} /> : null}
    </>
  );
}

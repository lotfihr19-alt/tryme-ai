import type { ProductCategory } from "@tryme/types";
import { Button, EmptyState } from "@tryme/ui";
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { SitePicker } from "@/components/dashboard/site-picker";
import { requireMerchant } from "@/lib/auth";
import { getSettings, listIntegrations, pickIntegration } from "@/lib/integrations";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { updateCategoriesAction } from "../widget/actions";
import { CategoriesForm } from "./categories-form";

export const metadata = { title: "Supported product categories" };

export default async function CategoriesPage({ searchParams }: { searchParams: Promise<{ site?: string }> }) {
  const { merchant } = await requireMerchant();
  const sites = await listIntegrations(merchant.id);
  const site = pickIntegration(sites, (await searchParams).site);
  if (!site) return (<><PageHeader title="Supported product categories" /><EmptyState title="Connect a website first" action={<Button asChild><Link href="/dashboard/integrations">Add website</Link></Button>} /></>);
  const supabase = await createSupabaseServerClient();
  const [settings, { data: providers }] = await Promise.all([
    getSettings(site.id),
    supabase.from("ai_providers").select("supported_categories").eq("is_enabled", true).eq("mode", "photo"),
  ]);
  // ai_providers is admin-readable only; fall back to the stable model's categories for merchants.
  const supported = new Set<ProductCategory>((providers ?? []).flatMap((p) => p.supported_categories as ProductCategory[]));
  const aiSupported: ProductCategory[] = supported.size ? [...supported] : ["t_shirts", "hoodies", "pullovers", "shirts", "jackets", "pants", "jeans", "shorts", "dresses", "skirts"];
  return (
    <>
      <PageHeader title="Supported product categories" lead="Choose which kinds of products show the Try-On button. Products themselves stay on your website: nothing is imported.">
        <SitePicker sites={sites.map((s) => ({ id: s.id, name: s.name }))} current={site.id} />
      </PageHeader>
      {settings ? <CategoriesForm key={site.id} integrationId={site.id} enabled={settings.enabled_categories} defaultCategory={settings.default_category} aiSupported={aiSupported} action={updateCategoriesAction} /> : null}
    </>
  );
}

import { DEFAULT_WIDGET_URL } from "@tryme/config";
import { htmlSnippet } from "@tryme/integrations";
import { Badge, Button, Card, EmptyState } from "@tryme/ui";
import { Check, Circle } from "lucide-react";
import Link from "next/link";
import { CopyField } from "@/components/dashboard/copy-field";
import { PageHeader } from "@/components/dashboard/page-header";
import { SitePicker } from "@/components/dashboard/site-picker";
import { requireMerchant } from "@/lib/auth";
import { publicEnv } from "@/lib/env";
import { fmtDateTime } from "@/lib/format";
import { PLATFORM_LABEL, installState, listIntegrations, pickIntegration } from "@/lib/integrations";

export const metadata = { title: "Installation" };

const widgetUrl = process.env.NEXT_PUBLIC_WIDGET_URL ?? DEFAULT_WIDGET_URL;

function Section({ id, title, badge, children }: { id: string; title: string; badge?: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="grid scroll-mt-6 gap-4 p-6">
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl">{title}</h2>{badge ? <Badge tone="signal">{badge}</Badge> : null}</div>
      {children}
    </Card>
  );
}

export default async function InstallPage({ searchParams }: { searchParams: Promise<{ site?: string; new?: string }> }) {
  const { merchant } = await requireMerchant();
  const sp = await searchParams;
  const sites = await listIntegrations(merchant.id);
  const site = pickIntegration(sites, sp.site);
  if (!site) {
    return (<><PageHeader title="Installation instructions" /><EmptyState title="Connect a website first" body="Add your store's domain to get your site key and install code." action={<Button asChild><Link href="/dashboard/integrations">Add website</Link></Button>} /></>);
  }
  const key = site.public_site_key;
  const snippet = htmlSnippet(key, widgetUrl);
  const st = installState(site);
  const domain = site.integration_domains[0]?.hostname ?? "yourstore.com";
  const api = publicEnv.appUrl;
  const order = Array.from(new Set([site.platform, "shopify", "woocommerce", "html", "custom_api"].map((p) => (p === "other" ? "html" : p))));

  const sections: Record<string, React.ReactNode> = {
    html: (
      <Section key="html" id="html" title="Any website (HTML snippet)" badge={site.platform === "html" || site.platform === "other" ? "Your platform" : undefined}>
        <p className="text-sm text-muted-foreground">Paste this line once, before <code>&lt;/head&gt;</code> (or <code>&lt;/body&gt;</code>) in your site's shared layout. It loads on every page but only shows the button on product pages. Installing it also verifies <b>{domain}</b> automatically.</p>
        <CopyField value={snippet} label="Snippet" />
        <p className="text-sm text-muted-foreground">Product name, image, price, colour and size are read from your page (schema.org Product data, Open Graph tags, or the platform's own data). If your theme has none of those, set CSS selectors in <Link className="underline" href={`/dashboard/widget?site=${site.id}`}>Widget customization</Link>.</p>
      </Section>
    ),
    shopify: (
      <Section key="shopify" id="shopify" title="Shopify" badge={site.platform === "shopify" ? "Your platform" : undefined}>
        <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
          <li>Install the <b>TRYON AI</b> app on your Shopify store (it adds a theme app embed, nothing else).</li>
          <li>In <b>Online Store → Themes → Customize → App embeds</b>, turn on <b>TRYON AI Try-On</b>.</li>
          <li>Paste your site key in the embed settings and save.</li>
        </ol>
        <CopyField value={key} label="Site key" />
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold">No app? Install manually</summary>
          <p className="mt-2 text-muted-foreground">Online Store → Themes → ⋯ → Edit code → <code>layout/theme.liquid</code>, paste the snippet just before <code>&lt;/head&gt;</code>, save.</p>
          <div className="mt-2"><CopyField value={snippet} /></div>
        </details>
        <p className="text-sm text-muted-foreground">The widget reads Shopify's product and selected variant data, so the right colour and size are used. Your products, variants, cart and checkout stay in Shopify.</p>
      </Section>
    ),
    woocommerce: (
      <Section key="woocommerce" id="woocommerce" title="WooCommerce (WordPress)" badge={site.platform === "woocommerce" ? "Your platform" : undefined}>
        <ol className="grid list-decimal gap-2 pl-5 text-[15px]">
          <li><a className="font-semibold underline" href="/downloads/tryon-ai-woocommerce.zip" download>Download the TRYON AI plugin</a>.</li>
          <li>In WordPress: <b>Plugins → Add New → Upload Plugin</b>, choose the zip, then <b>Activate</b>.</li>
          <li>Open <b>WooCommerce → TRYON AI</b>, paste your site key and save.</li>
        </ol>
        <CopyField value={key} label="Site key" />
        <p className="text-sm text-muted-foreground">The plugin loads the widget only on product pages, passes the WooCommerce product and variation data to it, and adds the verification tag for you.</p>
      </Section>
    ),
    custom_api: (
      <Section key="custom_api" id="custom" title="React, Next.js and custom storefronts" badge={site.platform === "custom_api" ? "Your platform" : undefined}>
        <p className="text-sm text-muted-foreground">Add the snippet to your root layout. On single-page apps the widget follows client-side navigation. If your product pages don't expose product data, pass it yourself:</p>
        <CopyField multiline label="Next.js (app/layout.tsx)" value={`import Script from "next/script";\n\n<Script src="${widgetUrl}" data-site-key="${key}" strategy="afterInteractive" />`} />
        <CopyField multiline label="Tell the widget which product is shown (any framework)" value={`window.TryOnAI = window.TryOnAI || [];\nconst product = {\n  name: "Blue Classic Shirt",\n  image: "https://${domain}/images/blue-shirt.jpg",\n  color: selectedColor, size: selectedSize,\n  price: 50, currency: "EUR", category: "shirts",\n};\nif (Array.isArray(window.TryOnAI)) window.TryOnAI.push(["setProduct", product]);\nelse window.TryOnAI.setProduct(product);`} />
        <p className="text-sm font-semibold">Developer API (server-to-server)</p>
        <p className="text-sm text-muted-foreground">Create a secret key on the <Link className="underline" href={`/dashboard/integrations/${site.id}`}>website page</Link>. Pro and Business plans.</p>
        <CopyField multiline value={`curl -X POST ${api}/api/v1/tryons \\\n  -H "Authorization: Bearer sk_live_…" \\\n  -F photo=@shopper.jpg -F consent=true \\\n  -F 'product={"name":"Blue Classic Shirt","imageUrl":"https://${domain}/blue.jpg","pageUrl":"https://${domain}/products/blue-shirt","category":"shirts"}'\n\ncurl ${api}/api/v1/tryons/JOB_ID -H "Authorization: Bearer sk_live_…"`} />
      </Section>
    ),
  };

  return (
    <>
      <PageHeader title="Installation instructions" lead="One installation on your existing website. No products to upload, nothing else to change.">
        <SitePicker sites={sites.map((s) => ({ id: s.id, name: s.name }))} current={site.id} />
      </PageHeader>
      {sp.new ? <p role="status" className="mb-6 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{site.name} is connected. Install the code below and you're done.</p> : null}

      <Card className="mb-6 grid gap-3 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl">Status for {site.name}</h2><Badge tone={st.tone}>{st.label}</Badge></div>
        <ul className="grid gap-2 text-[15px]">
          {([
            ["Domain registered", st.done.domain, site.integration_domains.map((d) => d.hostname).join(", ")],
            ["Widget seen on your website", st.done.installed, site.last_seen_at ? `last ${fmtDateTime(site.last_seen_at)}` : "open any page of your store after installing"],
            ["Domain verified", st.done.verified, st.done.verified ? "try-on is live" : "automatic once the snippet is found"],
          ] as const).map(([l, d, hint]) => (
            <li key={l} className="flex items-center gap-2">{d ? <Check className="size-5 text-success" aria-label="Done" /> : <Circle className="size-5 text-muted-foreground" aria-label="To do" />}<span>{l}</span><span className="text-sm text-muted-foreground">· {hint}</span></li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">Check detection on any product page by adding <code>?tryon_debug=1</code> to its URL: the widget prints what it found in the browser console. Platform: {PLATFORM_LABEL[site.platform]}.</p>
      </Card>
      <div className="grid gap-6">{order.map((p) => sections[p])}</div>
    </>
  );
}

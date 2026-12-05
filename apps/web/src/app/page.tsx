import { DEFAULT_PLANS } from "@tryme/config";
import { formatPrice } from "@tryme/billing";
import { Badge, Button } from "@tryme/ui";
import { Camera, Check, Code2, Globe, ShieldCheck, Sparkles, Store } from "lucide-react";
import Link from "next/link";
import { MirrorIllustration } from "@/components/mirror-illustration";
import { SiteHeader } from "@/components/site-header";

const steps = [
  { icon: Globe, title: "Connect your website", body: "Create an account and register your store's domain. You get a public site key." },
  { icon: Code2, title: "Install one snippet", body: "Paste one script tag, or install the Shopify or WooCommerce plugin. That also verifies your domain." },
  { icon: Sparkles, title: "Shoppers try it on", body: "A “Try it on” button appears on your product pages. Results open right on your site." },
];

const merchantPoints = [
  "Works with the products already on your pages: nothing to upload or re-create",
  "Reads product name, image, colour, size and price from your page automatically",
  "Your store keeps cart, checkout, orders and inventory exactly as they are",
  "Usage, credits and conversion analytics per website",
];

const platforms = ["Shopify", "WooCommerce", "Custom HTML", "React / Next.js", "Any site via API"];

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="gutter py-12 md:py-20">
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-12 md:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
            <div>
              <Badge tone="signal" className="mb-6">Add-on for your existing store</Badge>
              <h1 className="text-[clamp(44px,6.4vw,84px)]">Virtual try-on, added to the store you already have.</h1>
              <p className="mt-6 max-w-[34em] text-lg text-muted-foreground md:text-xl">
                TRYON AI adds a “Try it on” button to your product pages. Shoppers upload a photo or use their camera and see the
                item on themselves, without leaving your site. No new store, no catalogue to rebuild.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild variant="signal" size="lg"><Link href="/signup">Add try-on to my store</Link></Button>
                <Button asChild variant="outline" size="lg"><a href="#how">See how it works</a></Button>
              </div>
              <dl className="mt-12 grid max-w-xl grid-cols-[repeat(auto-fit,minmax(9em,1fr))] gap-6 border-t pt-6">
                <div><dt className="text-sm text-muted-foreground">Generation time</dt><dd className="font-display text-3xl">5–17 s</dd></div>
                <div><dt className="text-sm text-muted-foreground">Install</dt><dd className="font-display text-3xl">1 line</dd></div>
                <div><dt className="text-sm text-muted-foreground">Failed images</dt><dd className="font-display text-3xl">Free</dd></div>
              </dl>
            </div>
            <div className="relative mx-auto w-full max-w-[420px]">
              <MirrorIllustration className="h-auto w-full" />
              <div className="absolute -left-4 bottom-10 rounded-2xl border bg-card px-4 py-3 shadow-sm sm:-left-10">
                <p className="text-sm font-semibold">Navy tailored blazer</p>
                <p className="text-sm text-muted-foreground">€139 · Sizes S–XL</p>
              </div>
              <p className="mt-3 text-center text-xs text-muted-foreground">Illustration</p>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="gutter scroll-mt-20 border-t py-16 md:py-24">
          <div className="mx-auto max-w-[1240px]">
            <h2 className="max-w-2xl text-[clamp(34px,4.4vw,52px)]">Live on your product pages in three steps</h2>
            <pre className="mt-8 overflow-x-auto rounded-[var(--radius)] border bg-muted p-4 text-sm"><code>{`<script src="https://cdn.tryonai.com/widget.js" data-site-key="pk_live_…" async></script>`}</code></pre>
            <p className="mt-3 flex flex-wrap gap-2 text-sm text-muted-foreground">Works on {platforms.map((p) => <Badge key={p}>{p}</Badge>)}</p>
            <ol className="mt-12 grid gap-8 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s.title} className="border-t-2 border-foreground pt-5">
                  <div className="flex items-center gap-3">
                    <span className="font-display text-4xl text-signal">{i + 1}</span>
                    <s.icon className="size-5" aria-hidden />
                  </div>
                  <h3 className="mt-4 text-2xl">{s.title}</h3>
                  <p className="mt-2 text-muted-foreground">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Two audiences */}
        <section id="merchants" className="gutter scroll-mt-20 bg-foreground py-16 text-background md:py-24">
          <div className="mx-auto grid max-w-[1240px] gap-12 md:grid-cols-2">
            <div>
              <Store className="mb-5 size-7 text-signal" aria-hidden />
              <h2 className="text-[clamp(34px,4.4vw,52px)]">Your store stays your store</h2>
              <p className="mt-4 max-w-lg text-background/70">Your website remains the source of truth for products, prices, sizes, cart and checkout. TRYON AI only adds the try-on.</p>
              <ul className="mt-8 space-y-3">
                {merchantPoints.map((p) => (
                  <li key={p} className="flex gap-3"><Check className="mt-1 size-4 shrink-0 text-signal" aria-hidden />{p}</li>
                ))}
              </ul>
            </div>
            <div className="grid content-start gap-4 sm:grid-cols-2">
              <div className="rounded-[var(--radius)] border border-background/15 p-6">
                <Sparkles className="size-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-2xl">Photo try-on</h3>
                <p className="mt-2 text-background/70">AI image of the shopper wearing the exact product and colour they selected, with a before/after view.</p>
              </div>
              <div className="rounded-[var(--radius)] border border-background/15 p-6">
                <Camera className="size-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-2xl">Live camera</h3>
                <p className="mt-2 text-background/70">Real-time camera preview for tops and dresses, then one tap to create the AI photo.</p>
              </div>
              <div className="rounded-[var(--radius)] border border-background/15 p-6 sm:col-span-2">
                <ShieldCheck className="size-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-2xl">Private by design</h3>
                <p className="mt-2 text-background/70">Shopper photos are used only with consent, are never shown to you or anyone else, and are deleted automatically (24 hours by default).</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="gutter scroll-mt-20 py-16 md:py-24">
          <div className="mx-auto max-w-[1240px]">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-[clamp(34px,4.4vw,52px)]">Simple plans, pay for results</h2>
              <p className="text-muted-foreground">1 credit = 1 successful try-on image. Failed try-ons are free. 14-day trial.</p>
            </div>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {DEFAULT_PLANS.map((p) => (
                <div key={p.id} className={`flex flex-col rounded-[var(--radius)] border p-7 ${p.id === "pro" ? "border-signal bg-blush/50" : ""}`}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-2xl">{p.name}</h3>
                    {p.id === "pro" ? <Badge tone="signal">Most popular</Badge> : null}
                  </div>
                  <p className="mt-4 font-display text-5xl">{formatPrice(p.priceMonthlyCents, p.currency)}<span className="font-sans text-base text-muted-foreground"> / month</span></p>
                  <ul className="mt-6 flex-1 space-y-2.5 text-[15px]">
                    <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />{p.monthlyCredits.toLocaleString("en")} AI credits a month</li>
                    <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />{p.maxIntegrations === 1 ? "1 website" : `Up to ${p.maxIntegrations} websites`}</li>
                    <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Shopify, WooCommerce and HTML widget</li>
                    {p.features.liveAr ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Live camera try-on</li> : null}
                    {p.features.analytics ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Conversion analytics</li> : null}
                    {p.features.api ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Developer API</li> : null}
                    {p.features.removeBranding ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Remove “Powered by” branding</li> : null}
                  </ul>
                  <Button asChild className="mt-8" variant={p.id === "pro" ? "signal" : "outline"}>
                    <Link href={`/signup?plan=${p.id}`}>Start with {p.name}</Link>
                  </Button>
                </div>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted-foreground">Prices in euros, excluding VAT. Example pricing; plans are configurable.</p>
          </div>
        </section>
      </main>
      <footer className="gutter border-t py-8 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-[1240px] flex-wrap justify-between gap-4">
          <span>© {new Date().getFullYear()} TRYON AI</span>
          <nav className="flex gap-5"><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link><a href="#pricing">Pricing</a></nav>
        </div>
      </footer>
    </>
  );
}

import { DEFAULT_PLANS } from "@tryme/config";
import { formatPrice } from "@tryme/billing";
import { Badge, Button } from "@tryme/ui";
import { Camera, Check, Link2, ShieldCheck, Sparkles, Store, Upload } from "lucide-react";
import Link from "next/link";
import { MirrorIllustration } from "@/components/mirror-illustration";
import { SiteHeader } from "@/components/site-header";

const steps = [
  { icon: Upload, title: "Add your products", body: "Upload photos, colours and sizes once. TRYME prepares every item for try-on." },
  { icon: Link2, title: "Share a try-on link", body: "Post it on Instagram, Facebook or your shop. Shoppers don't need an account." },
  { icon: Sparkles, title: "Shoppers see the fit", body: "They add one photo and get an AI image of themselves wearing your piece." },
];

const merchantPoints = [
  "Product catalogue with variants, sizes and stock",
  "Try-on history and engagement per product",
  "Credit wallet: you're only charged for successful images",
  "Embeddable “Try it on” button for Shopify and other stores (coming)",
];

export default function LandingPage() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="gutter py-12 md:py-20">
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-center gap-12 md:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]">
            <div>
              <Badge tone="signal" className="mb-6">AI virtual fitting room</Badge>
              <h1 className="text-[clamp(44px,6.4vw,84px)]">Let shoppers see it on themselves.</h1>
              <p className="mt-6 max-w-[34em] text-lg text-muted-foreground md:text-xl">
                TRYME AI turns any clothing product into a try-on. One photo in, a realistic image of the customer wearing your piece out.
                Fewer returns, more confident buyers.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild variant="signal" size="lg"><Link href="/signup?role=merchant">Open your store</Link></Button>
                <Button asChild variant="outline" size="lg"><a href="#how">See how it works</a></Button>
              </div>
              <dl className="mt-12 grid max-w-xl grid-cols-[repeat(auto-fit,minmax(9em,1fr))] gap-6 border-t pt-6">
                <div><dt className="text-sm text-muted-foreground">Generation time</dt><dd className="font-display text-3xl">5–17 s</dd></div>
                <div><dt className="text-sm text-muted-foreground">Clothing types</dt><dd className="font-display text-3xl">13</dd></div>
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
            <h2 className="max-w-2xl text-[clamp(34px,4.4vw,52px)]">From product photo to try-on in three steps</h2>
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
              <h2 className="text-[clamp(34px,4.4vw,52px)]">For stores and sellers</h2>
              <p className="mt-4 max-w-lg text-background/70">Shopify stores, Instagram and Facebook sellers, and fashion brands run everything from one dashboard.</p>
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
                <p className="mt-2 text-background/70">AI image of the shopper wearing your product, with a before/after view to save or share.</p>
              </div>
              <div className="rounded-[var(--radius)] border border-background/15 p-6">
                <Camera className="size-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-2xl">Live camera</h3>
                <p className="mt-2 text-background/70">Body-tracked AR preview in the browser and app. <span className="whitespace-nowrap">In development.</span></p>
              </div>
              <div className="rounded-[var(--radius)] border border-background/15 p-6 sm:col-span-2">
                <ShieldCheck className="size-6 text-signal" aria-hidden />
                <h3 className="mt-4 text-2xl">Private by design</h3>
                <p className="mt-2 text-background/70">Customer photos are never public, are only used with consent, and are deleted automatically after the retention period you choose.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="gutter scroll-mt-20 py-16 md:py-24">
          <div className="mx-auto max-w-[1240px]">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-[clamp(34px,4.4vw,52px)]">Plans that grow with your store</h2>
              <p className="text-muted-foreground">1 credit = 1 successful try-on image. 14-day trial.</p>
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
                    <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />{p.maxStores === 1 ? "1 store" : `Up to ${p.maxStores} stores`}</li>
                    {p.features.analytics ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Analytics</li> : null}
                    {p.features.shareableLinks ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Shareable try-on links</li> : null}
                    {p.features.advanced ? <li className="flex gap-2"><Check className="mt-1 size-4 text-signal" aria-hidden />Advanced features and priority support</li> : null}
                  </ul>
                  <Button asChild className="mt-8" variant={p.id === "pro" ? "signal" : "outline"}>
                    <Link href={`/signup?role=merchant&plan=${p.id}`}>Start with {p.name}</Link>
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
          <span>© {new Date().getFullYear()} TRYME AI</span>
          <nav className="flex gap-5"><Link href="/login">Log in</Link><Link href="/signup">Sign up</Link><a href="#pricing">Pricing</a></nav>
        </div>
      </footer>
    </>
  );
}

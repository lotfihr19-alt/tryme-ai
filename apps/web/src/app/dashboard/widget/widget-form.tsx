"use client";
import { Button, Card, FieldError, Input, Label, NativeSelect, Textarea } from "@tryme/ui";
import { Sparkles } from "lucide-react";
import { useActionState, useState } from "react";
import type { IntegrationSettings } from "@/lib/integrations";
import type { SettingsState } from "./actions";

export function WidgetForm({ integrationId, s, liveArAllowed, brandingRemovable, action }: {
  integrationId: string; s: IntegrationSettings; liveArAllowed: boolean; brandingRemovable: boolean;
  action: (st: SettingsState, f: FormData) => Promise<SettingsState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const fe = state.fieldErrors ?? {};
  const [label, setLabel] = useState(s.button_label);
  const [bg, setBg] = useState(s.button_style.background ?? "#111111");
  const [fg, setFg] = useState(s.button_style.color ?? "#ffffff");
  const [radius, setRadius] = useState(s.button_style.radius ?? 10);
  const [full, setFull] = useState(s.button_style.fullWidth !== false);
  const [accent, setAccent] = useState(s.accent_color);
  const sel = s.selectors ?? {};

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" noValidate>
      <input type="hidden" name="integrationId" value={integrationId} />
      <div className="grid content-start gap-6">
        {state.ok ? <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Saved. Changes reach your website within a minute.</p> : null}
        {state.error ? <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p> : null}

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Button</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="buttonLabel">Label</Label><Input id="buttonLabel" name="buttonLabel" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} aria-invalid={!!fe.buttonLabel} /><FieldError>{fe.buttonLabel}</FieldError></div>
            <div><Label htmlFor="buttonPlacement">Placement</Label>
              <NativeSelect id="buttonPlacement" name="buttonPlacement" defaultValue={s.button_placement}>
                <option value="after_add_to_cart">Below “Add to cart”</option>
                <option value="before_add_to_cart">Above “Add to cart”</option>
                <option value="floating">Floating corner button</option>
                <option value="custom">After a custom element (selector below)</option>
              </NativeSelect></div>
            <div><Label htmlFor="buttonBackground">Button colour</Label><div className="flex gap-2"><input type="color" aria-label="Pick button colour" value={bg} onChange={(e) => setBg(e.target.value)} className="h-11 w-12 rounded-lg border" /><Input id="buttonBackground" name="buttonBackground" value={bg} onChange={(e) => setBg(e.target.value)} aria-invalid={!!fe.buttonBackground} /></div><FieldError>{fe.buttonBackground}</FieldError></div>
            <div><Label htmlFor="buttonColor">Text colour</Label><div className="flex gap-2"><input type="color" aria-label="Pick text colour" value={fg} onChange={(e) => setFg(e.target.value)} className="h-11 w-12 rounded-lg border" /><Input id="buttonColor" name="buttonColor" value={fg} onChange={(e) => setFg(e.target.value)} aria-invalid={!!fe.buttonColor} /></div><FieldError>{fe.buttonColor}</FieldError></div>
            <div><Label htmlFor="buttonRadius">Corner radius ({radius}px)</Label><input id="buttonRadius" name="buttonRadius" type="range" min={0} max={32} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" /></div>
            <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="fullWidth" checked={full} onChange={(e) => setFull(e.target.checked)} className="size-4" />Full width</label>
          </div>
        </Card>

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Try-on window</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <div><Label htmlFor="accentColor">Accent colour</Label><div className="flex gap-2"><input type="color" aria-label="Pick accent colour" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-11 w-12 rounded-lg border" /><Input id="accentColor" name="accentColor" value={accent} onChange={(e) => setAccent(e.target.value)} /></div></div>
            <div><Label htmlFor="theme">Theme</Label><NativeSelect id="theme" name="theme" defaultValue={s.theme}><option value="auto">Match shopper's device</option><option value="light">Light</option><option value="dark">Dark</option></NativeSelect></div>
            <div><Label htmlFor="locale">Language</Label><NativeSelect id="locale" name="locale" defaultValue={s.locale}><option value="auto">Shopper's browser</option><option value="en">English</option><option value="fr">Français</option></NativeSelect></div>
          </div>
          <fieldset className="grid gap-2 text-[15px]">
            <legend className="mb-1 text-sm font-semibold">Try-on modes</legend>
            <label className="flex items-center gap-2"><input type="checkbox" name="photoEnabled" defaultChecked={s.photo_enabled} className="size-4" />AI photo try-on (1 credit per successful image)</label>
            <label className="flex items-center gap-2"><input type="checkbox" name="liveArEnabled" defaultChecked={s.live_ar_enabled} disabled={!liveArAllowed} className="size-4" />Live camera preview (no credits){liveArAllowed ? "" : " · Pro and Business plans"}</label>
            <FieldError>{fe.photoEnabled}</FieldError>
          </fieldset>
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" name="showBranding" defaultChecked={s.show_branding} disabled={!brandingRemovable} className="size-4" />Show “Powered by TRYON AI”{brandingRemovable ? "" : " (can be removed on Business)"}</label>
          <div className="max-w-xs"><Label htmlFor="dailyTryonLimit">Daily try-on limit for this website</Label><Input id="dailyTryonLimit" name="dailyTryonLimit" type="number" min={1} defaultValue={s.daily_tryon_limit} /><p className="mt-1 text-xs text-muted-foreground">Protects your credits from abuse.</p></div>
        </Card>

        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Product page detection</h2>
          <p className="text-sm text-muted-foreground">Usually nothing to set: product data is read from schema.org, Open Graph, Shopify or WooCommerce data on your pages. Use these only if detection misses something on a custom theme.</p>
          <div><Label htmlFor="productUrlPatterns">Product page URLs contain</Label><Textarea id="productUrlPatterns" name="productUrlPatterns" defaultValue={s.product_url_patterns.join("\n")} placeholder={"/products/\n/p/*"} rows={2} /><p className="mt-1 text-xs text-muted-foreground">One per line. Leave empty to detect products on any page. * matches anything.</p></div>
          <div className="grid gap-4 sm:grid-cols-2">
            {([["selProductName", "Product name", sel.productName, "h1.product-title"], ["selProductImage", "Main product image", sel.productImage, ".gallery img"], ["selPrice", "Price", sel.price, ".price"], ["selColor", "Selected colour", sel.color, "select[name=color]"], ["selSize", "Selected size", sel.size, "select[name=size]"], ["selButtonAnchor", "Place button after", sel.buttonAnchor, "form.add-to-cart"]] as const).map(([name, l, v, ph]) => (
              <div key={name}><Label htmlFor={name}>{l}</Label><Input id={name} name={name} defaultValue={v ?? ""} placeholder={ph} className="font-mono text-sm" aria-invalid={!!fe[name]} /><FieldError>{fe[name]}</FieldError></div>
            ))}
          </div>
        </Card>
        <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save widget"}</Button></div>
      </div>

      <div className="lg:sticky lg:top-8 lg:self-start">
        <Card className="overflow-hidden">
          <p className="border-b px-4 py-2 text-xs text-muted-foreground">Preview on a product page</p>
          <div className="grid gap-3 bg-white p-5 text-[#141414]">
            <div className="aspect-[4/5] rounded-lg bg-[#eef1f6]" aria-hidden />
            <p className="text-lg font-semibold">Blue Classic Shirt</p>
            <p className="text-sm">$50.00</p>
            <div className="h-11 rounded-md bg-[#141414] text-center text-sm leading-[44px] font-semibold text-white">Add to cart</div>
            <button type="button" className={`inline-flex h-11 items-center justify-center gap-2 px-5 text-[15px] font-semibold ${full ? "w-full" : "justify-self-start"}`} style={{ background: bg, color: fg, borderRadius: radius }}>
              <Sparkles className="size-4" aria-hidden />{label || "Try it on"}
            </button>
            <p className="text-xs" style={{ color: accent }}>Accent colour used in the try-on window</p>
          </div>
        </Card>
      </div>
    </form>
  );
}

"use client";
import { CATEGORY_META } from "@tryme/config";
import { PRODUCT_CATEGORIES } from "@tryme/types";
import { Button, Card, FieldError, Input, Label, NativeSelect, Textarea } from "@tryme/ui";
import { ImagePlus, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { ProductFormState } from "./actions";

const TRYON_READY = new Set(["tops", "bottoms", "one-pieces"]);

export function ProductForm({ action, currency }: { action: (s: ProductFormState, f: FormData) => Promise<ProductFormState>; currency: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [category, setCategory] = useState("t_shirts");
  const [previews, setPreviews] = useState<{ url: string; name: string }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const fe = state.fieldErrors ?? {};
  useEffect(() => () => previews.forEach((p) => URL.revokeObjectURL(p.url)), [previews]);

  function onFiles(list: FileList | null) {
    previews.forEach((p) => URL.revokeObjectURL(p.url));
    setPreviews(Array.from(list ?? []).slice(0, 8).map((f) => ({ url: URL.createObjectURL(f), name: f.name })));
  }
  function clearFiles() {
    if (fileRef.current) fileRef.current.value = "";
    onFiles(null);
  }
  const family = CATEGORY_META[category as keyof typeof CATEGORY_META].family;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]" noValidate>
      <div className="grid content-start gap-6">
        {state.error ? <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p> : null}
        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Details</h2>
          <div><Label htmlFor="name">Product name</Label><Input id="name" name="name" required maxLength={120} aria-invalid={!!fe.name} placeholder="Linen overshirt" /><FieldError>{fe.name}</FieldError></div>
          <div><Label htmlFor="description">Description</Label><Textarea id="description" name="description" maxLength={4000} placeholder="Fabric, fit, care…" /><FieldError>{fe.description}</FieldError></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="category">Category</Label>
              <NativeSelect id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value)}>
                {PRODUCT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
              </NativeSelect>
              <p className="mt-1.5 text-xs text-muted-foreground">{TRYON_READY.has(family) ? "AI try-on supported." : "AI try-on for this category needs the FASHN Try-On Max model (not enabled yet)."}</p>
            </div>
            <div>
              <Label htmlFor="status">Visibility</Label>
              <NativeSelect id="status" name="status" defaultValue="draft">
                <option value="draft">Draft (only you)</option>
                <option value="active">Active (shoppers can try it on)</option>
              </NativeSelect>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
            <div><Label htmlFor="price">Price</Label><Input id="price" name="price" inputMode="decimal" required placeholder="59.00" aria-invalid={!!fe.price} /><FieldError>{fe.price}</FieldError></div>
            <div><Label htmlFor="currency">Currency</Label><Input id="currency" name="currency" defaultValue={currency} maxLength={3} className="uppercase" /><FieldError>{fe.currency}</FieldError></div>
          </div>
          <div><Label htmlFor="externalUrl">Product page link (optional)</Label><Input id="externalUrl" name="externalUrl" type="url" placeholder="https://yourshop.com/products/linen-overshirt" aria-invalid={!!fe.externalUrl} /><FieldError>{fe.externalUrl}</FieldError><p className="mt-1.5 text-xs text-muted-foreground">Shoppers go here to buy after trying on.</p></div>
        </Card>
        <Card className="grid gap-4 p-6">
          <h2 className="text-2xl">Colours, sizes and stock</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><Label htmlFor="colors">Colours</Label><Input id="colors" name="colors" placeholder="Sand, Navy" /></div>
            <div><Label htmlFor="sizes">Sizes</Label><Input id="sizes" name="sizes" placeholder="S, M, L, XL" /></div>
          </div>
          <div className="max-w-[200px]"><Label htmlFor="stockPerVariant">Stock per variant</Label><Input id="stockPerVariant" name="stockPerVariant" type="number" min={0} defaultValue={0} /></div>
          <FieldError>{fe.colors}</FieldError>
          <p className="text-xs text-muted-foreground">We create one variant for each colour and size combination. You can edit stock per variant later.</p>
        </Card>
      </div>
      <div className="grid content-start gap-6">
        <Card className="p-6">
          <h2 className="text-2xl">Images</h2>
          <p className="mt-1 text-sm text-muted-foreground">Up to 8. The first is used for try-on: front view, plain background, no model if possible.</p>
          <label htmlFor="images" className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-input px-4 py-8 text-center hover:border-signal has-focus-visible:ring-2 has-focus-visible:ring-ring">
            <ImagePlus className="mb-2 size-6" aria-hidden />
            <span className="font-semibold">Choose images</span>
            <span className="text-sm text-muted-foreground">JPG, PNG or WebP · at least 400×400 · max 10 MB</span>
            <input ref={fileRef} id="images" name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
          </label>
          <FieldError>{fe.images}</FieldError>
          {previews.length ? (
            <>
              <ul className="mt-4 grid grid-cols-3 gap-2">
                {previews.map((p, i) => (
                  <li key={p.url} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                    <img src={p.url} alt={p.name} className="size-full object-cover" />
                    {i === 0 ? <span className="absolute left-1 top-1 rounded-full bg-signal px-2 py-0.5 text-[11px] font-semibold text-signal-foreground">Try-on</span> : null}
                  </li>
                ))}
              </ul>
              <button type="button" onClick={clearFiles} className="mt-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><X className="size-4" />Clear images</button>
            </>
          ) : null}
        </Card>
        <div className="flex gap-3">
          <Button type="submit" variant="signal" disabled={pending} className="flex-1">{pending ? "Saving…" : "Save product"}</Button>
          <Button asChild variant="outline"><Link href="/dashboard/products">Cancel</Link></Button>
        </div>
      </div>
    </form>
  );
}

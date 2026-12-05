"use client";
import { CATEGORY_META } from "@tryme/config/categories-meta";
import { PRODUCT_CATEGORIES, type ProductCategory } from "@tryme/types";
import { Badge, Button, Card, Label, NativeSelect } from "@tryme/ui";
import { useActionState } from "react";
import type { SettingsState } from "../widget/actions";

export function CategoriesForm({ integrationId, enabled, defaultCategory, aiSupported, action }: {
  integrationId: string; enabled: ProductCategory[]; defaultCategory: ProductCategory | null; aiSupported: ProductCategory[];
  action: (s: SettingsState, f: FormData) => Promise<SettingsState>;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-6">
      <input type="hidden" name="integrationId" value={integrationId} />
      {state.ok ? <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Saved.</p> : null}
      {state.error ? <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p> : null}
      <Card className="divide-y">
        {PRODUCT_CATEGORIES.map((c) => {
          const m = CATEGORY_META[c];
          const ai = aiSupported.includes(c);
          return (
            <label key={c} className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <span className="flex items-center gap-3"><input type="checkbox" name="categories" value={c} defaultChecked={enabled.includes(c)} disabled={!ai} className="size-4" /><span className="font-semibold">{m.label}</span></span>
              <span className="flex flex-wrap gap-2">
                {ai ? <Badge tone="success">AI photo try-on</Badge> : <Badge tone="warning">Not supported by the current AI model</Badge>}
                {m.liveAr ? <Badge>Live camera</Badge> : null}
              </span>
            </label>
          );
        })}
      </Card>
      <Card className="grid max-w-xl gap-2 p-6">
        <Label htmlFor="defaultCategory">When a product page doesn't say what the item is</Label>
        <NativeSelect id="defaultCategory" name="defaultCategory" defaultValue={defaultCategory ?? ""}>
          <option value="">Let the AI work it out from the image</option>
          {PRODUCT_CATEGORIES.map((c) => <option key={c} value={c}>Treat it as {CATEGORY_META[c].label.toLowerCase()}</option>)}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">The category is detected from your page (product type, schema.org category, breadcrumbs or name). This is the fallback.</p>
      </Card>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save categories"}</Button></div>
    </form>
  );
}

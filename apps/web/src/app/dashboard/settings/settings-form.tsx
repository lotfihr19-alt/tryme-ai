"use client";
import { Button, Card, FieldError, Input, Label, NativeSelect, Textarea } from "@tryme/ui";
import { useActionState } from "react";
import type { SettingsState } from "./actions";

interface StoreValues { name: string; slug: string; description: string; website_url: string | null; default_currency: string; photo_retention_days: number }

export function SettingsForm({ store, action }: { store: StoreValues; action: (s: SettingsState, f: FormData) => Promise<SettingsState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-6" noValidate>
      {state.ok ? <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Settings saved.</p> : null}
      {state.error ? <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p> : null}
      <Card className="grid gap-4 p-6">
        <h2 className="text-2xl">Store</h2>
        <div><Label htmlFor="name">Store name</Label><Input id="name" name="name" defaultValue={store.name} aria-invalid={!!fe.name} /><FieldError>{fe.name}</FieldError></div>
        <div><Label htmlFor="slug">Store address</Label><Input id="slug" value={`/${store.slug}`} disabled readOnly /></div>
        <div><Label htmlFor="description">Short description</Label><Textarea id="description" name="description" defaultValue={store.description} maxLength={500} /></div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
          <div><Label htmlFor="websiteUrl">Website or shop link</Label><Input id="websiteUrl" name="websiteUrl" type="url" defaultValue={store.website_url ?? ""} placeholder="https://instagram.com/yourstore" aria-invalid={!!fe.websiteUrl} /><FieldError>{fe.websiteUrl}</FieldError></div>
          <div><Label htmlFor="defaultCurrency">Currency</Label><Input id="defaultCurrency" name="defaultCurrency" defaultValue={store.default_currency} maxLength={3} className="uppercase" aria-invalid={!!fe.defaultCurrency} /><FieldError>{fe.defaultCurrency}</FieldError></div>
        </div>
      </Card>
      <Card className="grid gap-4 p-6">
        <h2 className="text-2xl">Privacy</h2>
        <div className="max-w-xs">
          <Label htmlFor="photoRetentionDays">Delete customer photos and results after</Label>
          <NativeSelect id="photoRetentionDays" name="photoRetentionDays" defaultValue={String(store.photo_retention_days)}>
            {[1, 7, 30, 90].map((d) => <option key={d} value={d}>{d === 1 ? "1 day" : `${d} days`}</option>)}
          </NativeSelect>
        </div>
        <p className="text-sm text-muted-foreground">Shoppers can always delete their own photos sooner.</p>
      </Card>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button></div>
    </form>
  );
}

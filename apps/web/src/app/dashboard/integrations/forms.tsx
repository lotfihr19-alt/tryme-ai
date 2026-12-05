"use client";
import { PLATFORMS } from "@tryme/types";
import { Button, FieldError, Input, Label, NativeSelect } from "@tryme/ui";
import { useActionState } from "react";
import { CopyField } from "@/components/dashboard/copy-field";
import type { ActionState } from "./actions";

type Action = (s: ActionState, f: FormData) => Promise<ActionState>;

const PLATFORM_LABEL = { shopify: "Shopify", woocommerce: "WooCommerce (WordPress)", html: "HTML / any website", custom_api: "Custom website (developer API)", other: "Other platform" } as const;

function Banner({ state }: { state: ActionState }) {
  if (state.error) return <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>;
  if (state.message) return <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{state.message}</p>;
  return null;
}

export function NewIntegrationForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useActionState(action, {});
  const fe = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="grid gap-4" noValidate>
      <Banner state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor="name">Website name</Label><Input id="name" name="name" placeholder="My Shopify store" aria-invalid={!!fe.name} /><FieldError>{fe.name}</FieldError></div>
        <div><Label htmlFor="platform">Platform</Label>
          <NativeSelect id="platform" name="platform" defaultValue="shopify">
            {PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}
          </NativeSelect>
        </div>
      </div>
      <div><Label htmlFor="domain">Your store's domain</Label><Input id="domain" name="domain" placeholder="mystore.com" inputMode="url" aria-invalid={!!fe.domain} /><FieldError>{fe.domain}</FieldError>
        <p className="mt-1.5 text-xs text-muted-foreground">The existing website where shoppers browse your products. www. is included automatically.</p></div>
      <div><Button type="submit" variant="signal" disabled={pending}>{pending ? "Adding…" : "Add website and get install code"}</Button></div>
    </form>
  );
}

export function AddDomainForm({ action, integrationId }: { action: Action; integrationId: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3" noValidate>
      <Banner state={state} />
      <input type="hidden" name="integrationId" value={integrationId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1"><Label htmlFor="hostname">Add a domain</Label><Input id="hostname" name="hostname" placeholder="shop.example.com" aria-invalid={!!state.fieldErrors?.hostname} /><FieldError>{state.fieldErrors?.hostname}</FieldError></div>
        <label className="flex h-11 items-center gap-2 text-sm"><input type="checkbox" name="includeSubdomains" className="size-4" />Include subdomains</label>
        <Button type="submit" variant="outline" disabled={pending}>{pending ? "Adding…" : "Add domain"}</Button>
      </div>
    </form>
  );
}

export function VerifyButton({ action, integrationId, domainId }: { action: Action; integrationId: string; domainId: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-2">
      <input type="hidden" name="integrationId" value={integrationId} />
      <input type="hidden" name="domainId" value={domainId} />
      <div><Button type="submit" size="sm" disabled={pending}>{pending ? "Checking…" : "Verify now"}</Button></div>
      <Banner state={state} />
    </form>
  );
}

export function NewApiKeyForm({ action, integrationId }: { action: Action; integrationId: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="grid gap-3">
      <Banner state={state} />
      {state.secret ? (
        <div className="grid gap-2 rounded-xl border border-signal p-4">
          <p className="text-sm font-semibold">Copy this secret key now. It won't be shown again.</p>
          <CopyField value={state.secret} />
          <p className="text-xs text-muted-foreground">Use it only on your server. Never put it in your website's HTML or JavaScript.</p>
        </div>
      ) : null}
      <input type="hidden" name="integrationId" value={integrationId} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1"><Label htmlFor="keyname">Key name</Label><Input id="keyname" name="name" placeholder="Production server" /></div>
        <Button type="submit" variant="outline" disabled={pending}>{pending ? "Creating…" : "Create secret key"}</Button>
      </div>
    </form>
  );
}

"use client";
import { Button, Card, FieldError, Input, Label, NativeSelect } from "@tryme/ui";
import { useActionState } from "react";
import type { SettingsState } from "./actions";

interface Values { fullName: string; email: string; companyName: string; billingEmail: string; country: string; photoRetentionHours: number }

export function SettingsForm({ v, action }: { v: Values; action: (s: SettingsState, f: FormData) => Promise<SettingsState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const fe = state.fieldErrors ?? {};
  const field = (name: keyof Values, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><Label htmlFor={name}>{label}</Label><Input id={name} name={name} defaultValue={String(v[name] ?? "")} aria-invalid={!!fe[name]} {...props} /><FieldError>{fe[name]}</FieldError></div>
  );
  return (
    <form action={formAction} className="grid gap-6" noValidate>
      {state.ok ? <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Settings saved.</p> : null}
      {state.error ? <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p> : null}
      <Card className="grid gap-4 p-6">
        <h2 className="text-2xl">You</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {field("fullName", "Your name", { autoComplete: "name" })}
          <div><Label htmlFor="email">Login email</Label><Input id="email" value={v.email} disabled readOnly /></div>
        </div>
      </Card>
      <Card className="grid gap-4 p-6">
        <h2 className="text-2xl">Company</h2>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_120px]">
          {field("companyName", "Company or brand", { autoComplete: "organization" })}
          {field("billingEmail", "Billing email", { type: "email" })}
          {field("country", "Country", { maxLength: 2, className: "uppercase", placeholder: "FR" })}
        </div>
      </Card>
      <Card className="grid gap-4 p-6">
        <h2 className="text-2xl">Shopper privacy</h2>
        <div className="max-w-xs">
          <Label htmlFor="photoRetentionHours">Delete shopper photos and results after</Label>
          <NativeSelect id="photoRetentionHours" name="photoRetentionHours" defaultValue={String(v.photoRetentionHours)}>
            {[[1, "1 hour"], [24, "24 hours"], [72, "3 days"], [168, "7 days"], [720, "30 days"]].map(([h, l]) => <option key={h} value={h}>{l}</option>)}
          </NativeSelect>
        </div>
        <p className="text-sm text-muted-foreground">Photos are used only with the shopper's consent and only to create their try-on. You never see them.</p>
      </Card>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</Button></div>
    </form>
  );
}

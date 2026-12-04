"use client";
import { Button, FieldError, Input, Label } from "@tryme/ui";
import { useActionState, useState } from "react";
import type { FormState } from "./actions";

type Action = (s: FormState, f: FormData) => Promise<FormState>;

export function Field({ name, label, state, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string; state: FormState }) {
  const err = state.fieldErrors?.[name];
  return (
    <div>
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} aria-invalid={Boolean(err)} aria-describedby={err ? `${name}-err` : undefined} defaultValue={state.values?.[name]} {...rest} />
      <FieldError id={`${name}-err`}>{err}</FieldError>
    </div>
  );
}

function Banner({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">{state.error}</p>;
  if (state.message) return <p role="status" className="rounded-xl bg-success/10 px-4 py-3 text-sm text-success">{state.message}</p>;
  return null;
}

export function SignInForm({ action, next }: { action: Action; next?: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Banner state={state} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field name="email" label="Email" type="email" autoComplete="email" required state={state} />
      <Field name="password" label="Password" type="password" autoComplete="current-password" required state={state} />
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Signing in…" : "Log in"}</Button>
    </form>
  );
}

export function SignUpForm({ action, defaultRole }: { action: Action; defaultRole: "merchant" | "customer" }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [role, setRole] = useState<"merchant" | "customer">((state.values?.role as "merchant") ?? defaultRole);
  if (state.message) return <Banner state={state} />;
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Banner state={state} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">I want to</legend>
        <div className="grid grid-cols-2 gap-2">
          {([["merchant", "Sell clothes"], ["customer", "Try on clothes"]] as const).map(([v, l]) => (
            <label key={v} className={`flex h-11 cursor-pointer items-center justify-center rounded-[10px] border text-sm font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring ${role === v ? "border-foreground bg-foreground text-background" : "border-input"}`}>
              <input type="radio" name="role" value={v} checked={role === v} onChange={() => setRole(v)} className="sr-only" />{l}
            </label>
          ))}
        </div>
      </fieldset>
      <Field name="fullName" label="Your name" autoComplete="name" required state={state} />
      {role === "merchant" ? <Field name="storeName" label="Store name" autoComplete="organization" required state={state} /> : null}
      <Field name="email" label="Email" type="email" autoComplete="email" required state={state} />
      <Field name="password" label="Password" type="password" autoComplete="new-password" minLength={8} required state={state} placeholder="At least 8 characters" />
      <Button type="submit" variant="signal" className="w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</Button>
      <p className="text-xs text-muted-foreground">By creating an account you agree to the Terms and Privacy Policy.</p>
    </form>
  );
}

export function SimpleForm({ action, fields, submit }: { action: Action; fields: { name: string; label: string; type: string; autoComplete: string }[]; submit: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4" noValidate>
      <Banner state={state} />
      {fields.map((f) => <Field key={f.name} state={state} required {...f} />)}
      <Button type="submit" className="w-full" disabled={pending}>{pending ? "Please wait…" : submit}</Button>
    </form>
  );
}

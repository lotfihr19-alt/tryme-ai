"use server";
import { SignInSchema, SignUpSchema } from "@tryme/types";
import { redirect } from "next/navigation";
import { z } from "zod";
import { homeFor } from "@/lib/auth";
import { publicEnv, supabaseReady } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface FormState {
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
  values?: Record<string, string>;
}

const NOT_READY: FormState = { error: "Sign-in isn't available yet: the database (Supabase) is not connected. See docs/SETUP.md." };

function fieldErrors(err: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of err.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

const safeNext = (n: FormDataEntryValue | null) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : null);

export async function signUpAction(_: FormState, form: FormData): Promise<FormState> {
  const values = { fullName: String(form.get("fullName") ?? ""), email: String(form.get("email") ?? ""), role: String(form.get("role") ?? "merchant"), storeName: String(form.get("storeName") ?? "") };
  if (!supabaseReady) return { ...NOT_READY, values };
  const parsed = SignUpSchema.safeParse({ ...values, password: form.get("password"), storeName: values.storeName || undefined });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${publicEnv.appUrl}/auth/callback`,
      data: { role: parsed.data.role, full_name: parsed.data.fullName, store_name: parsed.data.storeName },
    },
  });
  if (error) return { error: error.message, values };
  if (!data.session) return { message: `We sent a confirmation link to ${parsed.data.email}. Open it to finish creating your account.` };
  redirect(homeFor(parsed.data.role));
}

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const values = { email: String(form.get("email") ?? "") };
  if (!supabaseReady) return { ...NOT_READY, values };
  const parsed = SignInSchema.safeParse({ email: values.email, password: form.get("password") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { error: "That email and password don't match an account.", values };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  redirect(safeNext(form.get("next")) ?? homeFor(profile?.role ?? "customer"));
}

export async function forgotPasswordAction(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseReady) return NOT_READY;
  const email = z.string().trim().email().safeParse(form.get("email"));
  if (!email.success) return { fieldErrors: { email: "Enter a valid email" } };
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${publicEnv.appUrl}/auth/callback?next=/update-password` });
  // Same answer whether or not the account exists, to avoid leaking emails.
  return { message: "If an account exists for that email, a reset link is on its way." };
}

export async function updatePasswordAction(_: FormState, form: FormData): Promise<FormState> {
  if (!supabaseReady) return NOT_READY;
  const pw = z.string().min(8, "Use at least 8 characters").max(72).safeParse(form.get("password"));
  if (!pw.success) return { fieldErrors: { password: pw.error.issues[0]!.message } };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: pw.data });
  if (error) return { error: error.message };
  redirect("/dashboard");
}

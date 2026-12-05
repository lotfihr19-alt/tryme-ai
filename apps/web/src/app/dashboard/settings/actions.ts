"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMerchant } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SettingsState { ok?: boolean; error?: string; fieldErrors?: Record<string, string> }

const AccountSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(80),
  companyName: z.string().trim().min(2, "Company name is too short").max(80),
  billingEmail: z.string().trim().email("Enter a valid email").or(z.literal("")),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a 2-letter country code like FR").or(z.literal("")),
  photoRetentionHours: z.coerce.number().int().min(1).max(720),
});

export async function updateAccountAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const { me, merchant } = await requireMerchant();
  const parsed = AccountSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { fieldErrors: fe };
  }
  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const [{ error: e1 }, { error: e2 }] = await Promise.all([
    supabase.from("users").update({ full_name: d.fullName }).eq("id", me.id),
    supabase.from("merchant_accounts").update({
      company_name: d.companyName, billing_email: d.billingEmail || null, country: d.country || null, photo_retention_hours: d.photoRetentionHours,
    }).eq("id", merchant.id),
  ]);
  if (e1 || e2) return { error: (e1 ?? e2)!.message };
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

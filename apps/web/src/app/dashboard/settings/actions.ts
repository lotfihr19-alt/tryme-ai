"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyStore, requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SettingsState { ok?: boolean; error?: string; fieldErrors?: Record<string, string> }

const StoreSettingsSchema = z.object({
  name: z.string().trim().min(2, "Store name is too short").max(80),
  description: z.string().trim().max(500),
  websiteUrl: z.string().trim().url("Enter a full link, starting with https://").or(z.literal("")),
  defaultCurrency: z.string().trim().length(3, "Use a 3-letter code like EUR").toUpperCase(),
  photoRetentionDays: z.coerce.number().int().min(1).max(365),
});

export async function updateStoreAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  if (!store) return { error: "No store found." };
  const parsed = StoreSettingsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { fieldErrors: fe };
  }
  const d = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("stores").update({
    name: d.name, description: d.description, website_url: d.websiteUrl || null,
    default_currency: d.defaultCurrency, photo_retention_days: d.photoRetentionDays,
  }).eq("id", store.id);
  if (error) return { error: error.message };
  revalidatePath("/dashboard", "layout");
  return { ok: true };
}

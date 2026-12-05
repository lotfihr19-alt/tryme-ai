"use server";
import { sanitizeSelectors } from "@tryme/integrations";
import { PRODUCT_CATEGORIES, type ProductCategory } from "@tryme/types";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMerchant } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface SettingsState { ok?: boolean; error?: string; fieldErrors?: Record<string, string> }

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #111111");
const WidgetSchema = z.object({
  integrationId: z.string().uuid(),
  buttonLabel: z.string().trim().min(1, "Enter a label").max(40),
  buttonPlacement: z.enum(["after_add_to_cart", "before_add_to_cart", "floating", "custom"]),
  buttonBackground: hex,
  buttonColor: hex,
  buttonRadius: z.coerce.number().int().min(0).max(32),
  fullWidth: z.string().optional(),
  accentColor: hex,
  theme: z.enum(["auto", "light", "dark"]),
  locale: z.enum(["auto", "en", "fr"]),
  showBranding: z.string().optional(),
  photoEnabled: z.string().optional(),
  liveArEnabled: z.string().optional(),
  productUrlPatterns: z.string().max(2000),
  selProductName: z.string().max(300).optional(),
  selProductImage: z.string().max(300).optional(),
  selPrice: z.string().max(300).optional(),
  selColor: z.string().max(300).optional(),
  selSize: z.string().max(300).optional(),
  selButtonAnchor: z.string().max(300).optional(),
  dailyTryonLimit: z.coerce.number().int().min(1).max(100000),
});

export async function updateWidgetAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const { merchant } = await requireMerchant();
  const parsed = WidgetSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { fieldErrors: fe };
  }
  const d = parsed.data;
  if (!d.photoEnabled && !d.liveArEnabled) return { fieldErrors: { photoEnabled: "Keep at least one try-on mode on." } };
  if (d.buttonPlacement === "custom" && !d.selButtonAnchor?.trim()) return { fieldErrors: { selButtonAnchor: "Custom placement needs an anchor selector." } };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("integration_settings").update({
    button_label: d.buttonLabel, button_placement: d.buttonPlacement,
    button_style: { background: d.buttonBackground, color: d.buttonColor, radius: d.buttonRadius, fullWidth: d.fullWidth === "on" },
    accent_color: d.accentColor, theme: d.theme, locale: d.locale, show_branding: d.showBranding === "on",
    photo_enabled: d.photoEnabled === "on", live_ar_enabled: d.liveArEnabled === "on",
    product_url_patterns: d.productUrlPatterns.split(/\n|,/).map((s) => s.trim()).filter(Boolean).slice(0, 20),
    selectors: sanitizeSelectors({ productName: d.selProductName, productImage: d.selProductImage, price: d.selPrice, color: d.selColor, size: d.selSize, buttonAnchor: d.selButtonAnchor }),
    daily_tryon_limit: d.dailyTryonLimit,
  }).eq("integration_id", d.integrationId).eq("merchant_id", merchant.id);
  if (error) return { error: error.message };
  revalidatePath("/dashboard/widget");
  return { ok: true };
}

export async function updateCategoriesAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const { merchant } = await requireMerchant();
  const integrationId = z.string().uuid().parse(form.get("integrationId"));
  const enabled = form.getAll("categories").map(String).filter((c): c is ProductCategory => (PRODUCT_CATEGORIES as readonly string[]).includes(c));
  if (!enabled.length) return { error: "Enable at least one category, or pause the website instead." };
  const def = String(form.get("defaultCategory") ?? "");
  const defaultCategory = (PRODUCT_CATEGORIES as readonly string[]).includes(def) ? (def as ProductCategory) : null;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("integration_settings").update({ enabled_categories: enabled, default_category: defaultCategory })
    .eq("integration_id", integrationId).eq("merchant_id", merchant.id);
  if (error) return { error: error.message };
  revalidatePath("/dashboard/categories");
  return { ok: true };
}

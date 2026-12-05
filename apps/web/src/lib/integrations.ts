import "server-only";
import type { Platform, ProductCategory } from "@tryme/types";
import { cache } from "react";
import { createSupabaseServerClient } from "./supabase/server";

export interface IntegrationSummary {
  id: string;
  name: string;
  platform: Platform;
  status: "pending" | "active" | "paused" | "disabled";
  public_site_key: string;
  installed_at: string | null;
  last_seen_at: string | null;
  created_at: string;
  integration_domains: { id: string; hostname: string; is_primary: boolean; include_subdomains: boolean; verified_at: string | null; verification_method: string | null; verification_token: string; last_check_at: string | null; last_check_error: string | null }[];
}

export interface IntegrationSettings {
  integration_id: string;
  button_label: string;
  button_placement: "after_add_to_cart" | "before_add_to_cart" | "floating" | "custom";
  button_style: { background?: string; color?: string; radius?: number; fullWidth?: boolean };
  accent_color: string;
  theme: "auto" | "light" | "dark";
  locale: string;
  show_branding: boolean;
  photo_enabled: boolean;
  live_ar_enabled: boolean;
  enabled_categories: ProductCategory[];
  default_category: ProductCategory | null;
  product_url_patterns: string[];
  selectors: Record<string, string>;
  daily_tryon_limit: number;
}

export const listIntegrations = cache(async (merchantId: string): Promise<IntegrationSummary[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("website_integrations")
    .select("id, name, platform, status, public_site_key, installed_at, last_seen_at, created_at, integration_domains(id, hostname, is_primary, include_subdomains, verified_at, verification_method, verification_token, last_check_at, last_check_error)")
    .eq("merchant_id", merchantId)
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []) as IntegrationSummary[];
});

/** Picks the integration named in ?site=, else the first one. */
export function pickIntegration(list: IntegrationSummary[], site?: string | string[]) {
  const id = Array.isArray(site) ? site[0] : site;
  return list.find((i) => i.id === id) ?? list[0] ?? null;
}

export async function getSettings(integrationId: string): Promise<IntegrationSettings | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("integration_settings").select("*").eq("integration_id", integrationId).maybeSingle();
  return data as IntegrationSettings | null;
}

export const PLATFORM_LABEL: Record<Platform, string> = {
  shopify: "Shopify", woocommerce: "WooCommerce", html: "HTML website", custom_api: "Custom (API)", other: "Other platform",
};

export function installState(i: IntegrationSummary): { label: string; tone: "success" | "warning" | "neutral" | "danger" | "signal"; done: { domain: boolean; installed: boolean; verified: boolean } } {
  const verified = i.integration_domains.some((d) => d.verified_at);
  const installed = Boolean(i.last_seen_at);
  const domain = i.integration_domains.length > 0;
  if (i.status === "disabled") return { label: "Disabled", tone: "danger", done: { domain, installed, verified } };
  if (i.status === "paused") return { label: "Paused", tone: "warning", done: { domain, installed, verified } };
  if (verified && installed) return { label: "Live", tone: "success", done: { domain, installed, verified } };
  if (verified) return { label: "Verified, waiting for first visit", tone: "signal", done: { domain, installed, verified } };
  if (installed) return { label: "Installed, verifying domain", tone: "signal", done: { domain, installed, verified } };
  return { label: "Not installed yet", tone: "neutral", done: { domain, installed, verified } };
}

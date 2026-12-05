import { CONSENT_TEXT_VERSION } from "@tryme/config";
import type { Platform, ProductCategory, WidgetConfig, WidgetSelectors } from "@tryme/types";

/** Row shapes as stored in Postgres (snake_case). */
export interface IntegrationSettingsRow {
  button_label: string;
  button_placement: WidgetConfig["button"]["placement"];
  button_style: { background?: string; color?: string; radius?: number; fullWidth?: boolean } | null;
  accent_color: string;
  theme: WidgetConfig["theme"];
  locale: string;
  show_branding: boolean;
  photo_enabled: boolean;
  live_ar_enabled: boolean;
  enabled_categories: ProductCategory[];
  default_category: ProductCategory | null;
  product_url_patterns: string[];
  selectors: WidgetSelectors | null;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const SELECTOR_KEYS: (keyof WidgetSelectors)[] = ["productName", "productImage", "price", "color", "size", "buttonAnchor"];

/** Only known keys, as plain strings, so merchant input can't inject anything but a CSS selector. */
export function sanitizeSelectors(input: unknown): WidgetSelectors {
  const out: WidgetSelectors = {};
  if (!input || typeof input !== "object") return out;
  for (const k of SELECTOR_KEYS) {
    const v = (input as Record<string, unknown>)[k];
    if (typeof v === "string" && v.trim() && v.length <= 300 && !/[<>{}]/.test(v)) out[k] = v.trim();
  }
  return out;
}

export function buildWidgetConfig(integration: { id: string; platform: Platform }, s: IntegrationSettingsRow, plan: { liveAr: boolean; removeBranding: boolean }): WidgetConfig {
  const style = s.button_style ?? {};
  return {
    integrationId: integration.id,
    button: {
      label: s.button_label,
      placement: s.button_placement,
      background: HEX.test(style.background ?? "") ? style.background! : "#111111",
      color: HEX.test(style.color ?? "") ? style.color! : "#ffffff",
      radius: Math.max(0, Math.min(32, Number(style.radius ?? 10) || 0)),
      fullWidth: style.fullWidth !== false,
    },
    accentColor: HEX.test(s.accent_color) ? s.accent_color : "#e5484d",
    theme: s.theme,
    locale: s.locale,
    showBranding: plan.removeBranding ? s.show_branding : true,
    modes: { photo: s.photo_enabled, liveAr: s.live_ar_enabled && plan.liveAr },
    enabledCategories: s.enabled_categories,
    defaultCategory: s.default_category,
    productUrlPatterns: s.product_url_patterns.filter((p) => p.length <= 200),
    selectors: sanitizeSelectors(s.selectors),
    platform: integration.platform,
    consentTextVersion: CONSENT_TEXT_VERSION,
  };
}

import type { PlanId } from "@tryme/types";
export * from "./env";
export * from "./categories";
export * from "./categories-meta";

/**
 * Default plans (prices approved 2026-12-04). Seeded into the `plans` table; admins can change
 * prices and credits there without a deploy. Plans limit website integrations, not stores.
 */
export interface PlanConfig {
  id: PlanId;
  name: string;
  priceMonthlyCents: number;
  priceYearlyCents: number;
  currency: "EUR";
  monthlyCredits: number;
  maxIntegrations: number;
  features: { analytics: boolean; liveAr: boolean; api: boolean; removeBranding: boolean };
}

export const DEFAULT_PLANS: readonly PlanConfig[] = [
  { id: "starter", name: "Starter", priceMonthlyCents: 1900, priceYearlyCents: 19000, currency: "EUR", monthlyCredits: 120, maxIntegrations: 1,
    features: { analytics: false, liveAr: false, api: false, removeBranding: false } },
  { id: "pro", name: "Pro", priceMonthlyCents: 4900, priceYearlyCents: 49000, currency: "EUR", monthlyCredits: 300, maxIntegrations: 3,
    features: { analytics: true, liveAr: true, api: true, removeBranding: false } },
  { id: "business", name: "Business", priceMonthlyCents: 9900, priceYearlyCents: 99000, currency: "EUR", monthlyCredits: 650, maxIntegrations: 10,
    features: { analytics: true, liveAr: true, api: true, removeBranding: true } },
] as const;

export const getPlan = (id: PlanId): PlanConfig => {
  const p = DEFAULT_PLANS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown plan ${id}`);
  return p;
};

/** Credits charged per successful photo try-on (1 output image). Live camera preview is free. */
export const CREDITS_PER_TRYON = 1;



/** Image rules for shopper photos. */
export const IMAGE_RULES = {
  maxBytes: 10 * 1024 * 1024,
  minWidth: 384,
  minHeight: 512,
  allowedMime: ["image/jpeg", "image/png", "image/webp"] as const,
  signedUrlTtlSeconds: 60 * 10,
  defaultRetentionHours: 24,
};

/** Bumped whenever the consent wording shown in the widget changes. */
export const CONSENT_TEXT_VERSION = "2026-12-05";

/** Public CDN URL of the widget, used in installation snippets. */
export const DEFAULT_WIDGET_URL = "https://cdn.tryonai.com/widget.js";

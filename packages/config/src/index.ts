import type { GarmentFamily, PlanId, ProductCategory } from "@tryme/types";
export * from "./env";

/**
 * Default plans (prices from the spec, credit counts approved 2026-12-04 to fit FASHN costs). These are defaults seeded into the
 * `plans` table; admins can change prices and credits there without a deploy.
 */
export interface PlanConfig {
  id: PlanId;
  name: string;
  priceMonthlyCents: number;
  currency: "EUR";
  monthlyCredits: number;
  maxStores: number;
  features: { analytics: boolean; shareableLinks: boolean; advanced: boolean; multiStore: boolean };
}

export const DEFAULT_PLANS: readonly PlanConfig[] = [
  { id: "starter", name: "Starter", priceMonthlyCents: 1900, currency: "EUR", monthlyCredits: 120, maxStores: 1,
    features: { analytics: false, shareableLinks: false, advanced: false, multiStore: false } },
  { id: "pro", name: "Pro", priceMonthlyCents: 4900, currency: "EUR", monthlyCredits: 300, maxStores: 1,
    features: { analytics: true, shareableLinks: true, advanced: false, multiStore: false } },
  { id: "business", name: "Business", priceMonthlyCents: 9900, currency: "EUR", monthlyCredits: 650, maxStores: 5,
    features: { analytics: true, shareableLinks: true, advanced: true, multiStore: true } },
] as const;

export const getPlan = (id: PlanId): PlanConfig => {
  const p = DEFAULT_PLANS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown plan ${id}`);
  return p;
};

/** Credits charged per successful photo try-on (1 output image). */
export const CREDITS_PER_TRYON = 1;

export const CATEGORY_META: Record<ProductCategory, { label: string; family: GarmentFamily }> = {
  t_shirts: { label: "T-shirts", family: "tops" },
  hoodies: { label: "Hoodies", family: "tops" },
  pullovers: { label: "Pullovers", family: "tops" },
  shirts: { label: "Shirts", family: "tops" },
  jackets: { label: "Jackets", family: "tops" },
  pants: { label: "Pants", family: "bottoms" },
  jeans: { label: "Jeans", family: "bottoms" },
  shorts: { label: "Shorts", family: "bottoms" },
  dresses: { label: "Dresses", family: "one-pieces" },
  skirts: { label: "Skirts", family: "bottoms" },
  hats: { label: "Hats", family: "headwear" },
  shoes: { label: "Shoes", family: "footwear" },
  accessories: { label: "Accessories", family: "accessory" },
};

/** Image rules for customer photos and product images. */
export const IMAGE_RULES = {
  maxBytes: 10 * 1024 * 1024,
  minWidth: 512,
  minHeight: 768,
  allowedMime: ["image/jpeg", "image/png", "image/webp"] as const,
  signedUrlTtlSeconds: 60 * 10,
  defaultPhotoRetentionDays: 30,
};

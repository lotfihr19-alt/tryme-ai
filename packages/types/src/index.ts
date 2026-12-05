import { z } from "zod";

/**
 * TRYON AI is an add-on for EXISTING e-commerce websites. There are no store, product,
 * cart or order types here on purpose: the merchant's website owns that data. Product
 * information reaches TRYON AI only as a temporary `ProductContext` detected on the page.
 */

export const ROLES = ["merchant", "super_admin"] as const;
export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

/** Garment categories a merchant can enable for try-on. */
export const PRODUCT_CATEGORIES = [
  "t_shirts", "hoodies", "pullovers", "shirts", "jackets", "pants", "jeans",
  "shorts", "dresses", "skirts", "hats", "shoes", "accessories",
] as const;
export const ProductCategorySchema = z.enum(PRODUCT_CATEGORIES);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

/**
 * Garment family used by try-on models (FASHN v1.6 uses tops / bottoms / one-pieces).
 * "auto" lets the model decide when the page gave no usable category.
 */
export type GarmentFamily = "tops" | "bottoms" | "one-pieces" | "headwear" | "footwear" | "accessory" | "auto";

export const PLATFORMS = ["shopify", "woocommerce", "html", "custom_api", "other"] as const;
export const PlatformSchema = z.enum(PLATFORMS);
export type Platform = z.infer<typeof PlatformSchema>;

export const INTEGRATION_STATUSES = ["pending", "active", "paused", "disabled"] as const;
export type IntegrationStatus = (typeof INTEGRATION_STATUSES)[number];

export const DETECTION_SOURCES = ["json_ld", "open_graph", "shopify", "woocommerce", "selectors", "js_api", "server_api"] as const;
export type DetectionSource = (typeof DETECTION_SOURCES)[number];

export const TRYON_MODES = ["photo", "live_ar"] as const;
export type TryOnMode = (typeof TRYON_MODES)[number];

export const TRYON_JOB_STATUSES = ["queued", "processing", "succeeded", "failed", "canceled"] as const;
export type TryOnJobStatus = (typeof TRYON_JOB_STATUSES)[number];

export const PLAN_IDS = ["starter", "pro", "business"] as const;
export const PlanIdSchema = z.enum(PLAN_IDS);
export type PlanId = z.infer<typeof PlanIdSchema>;

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "canceled", "incomplete"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const CREDIT_TX_TYPES = ["grant", "purchase", "reserve", "release", "consume", "admin_adjustment", "expire"] as const;
export type CreditTxType = (typeof CREDIT_TX_TYPES)[number];

export const ANALYTICS_EVENTS = [
  "widget_loaded", "product_detected", "product_not_detected", "button_shown", "button_clicked",
  "modal_opened", "photo_selected", "tryon_started", "tryon_succeeded", "tryon_failed",
  "live_ar_started", "result_downloaded", "return_to_product", "modal_closed",
] as const;
export type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[number];

/* ---------- Product context (temporary, detected on the merchant's page) ---------- */

const httpUrl = z.string().trim().url().max(2048).refine((u) => /^https?:\/\//i.test(u), "Must be an http(s) URL");
const httpsUrl = z.string().trim().url().max(2048).refine((u) => /^https:\/\//i.test(u), "Product image must be served over https");

export const ProductVariantSchema = z.object({
  id: z.string().max(120).optional(),
  title: z.string().max(200).optional(),
  color: z.string().max(60).optional(),
  size: z.string().max(40).optional(),
  imageUrl: httpsUrl.optional(),
  price: z.number().nonnegative().optional(),
  available: z.boolean().optional(),
});
export type ProductVariant = z.infer<typeof ProductVariantSchema>;

export const ProductContextSchema = z.object({
  source: z.enum(DETECTION_SOURCES),
  name: z.string().trim().min(1).max(200),
  imageUrl: httpsUrl,
  productUrl: httpUrl.optional(),
  pageUrl: httpUrl,
  externalProductId: z.string().max(120).optional(),
  externalVariantId: z.string().max(120).optional(),
  category: ProductCategorySchema.optional(),
  categoryHint: z.string().max(200).optional(),
  color: z.string().max(60).optional(),
  size: z.string().max(40).optional(),
  price: z.number().nonnegative().max(10_000_000).optional(),
  currency: z.string().length(3).toUpperCase().optional(),
  variants: z.array(ProductVariantSchema).max(250).default([]),
});
export type ProductContext = z.infer<typeof ProductContextSchema>;

/* ---------- Widget configuration served to the merchant's website ---------- */

export interface WidgetSelectors {
  productName?: string;
  productImage?: string;
  price?: string;
  color?: string;
  size?: string;
  /** Where to insert the Try-On button (default: next to the add-to-cart button). */
  buttonAnchor?: string;
}

export interface WidgetConfig {
  integrationId: string;
  button: {
    label: string;
    placement: "after_add_to_cart" | "before_add_to_cart" | "floating" | "custom";
    background: string;
    color: string;
    radius: number;
    fullWidth: boolean;
  };
  accentColor: string;
  theme: "auto" | "light" | "dark";
  locale: string;
  showBranding: boolean;
  modes: { photo: boolean; liveAr: boolean };
  enabledCategories: ProductCategory[];
  defaultCategory: ProductCategory | null;
  productUrlPatterns: string[];
  selectors: WidgetSelectors;
  platform: Platform;
  consentTextVersion: string;
}

/* ---------- Input schemas shared by web, API routes and plugins ---------- */

export const SignUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(80),
  companyName: z.string().trim().min(2, "Enter your company or brand name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});
export type SignUpInput = z.infer<typeof SignUpSchema>;

export const SignInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

export const IntegrationInputSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(80),
  platform: PlatformSchema,
  domain: z.string().trim().min(3, "Enter your website address").max(253),
});
export type IntegrationInput = z.infer<typeof IntegrationInputSchema>;

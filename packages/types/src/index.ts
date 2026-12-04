import { z } from "zod";

/** Roles stored on profiles.role. Customers can also act anonymously via try-on links. */
export const ROLES = ["merchant", "customer", "super_admin"] as const;
export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

/** Product categories from the spec. `tryonCategory` maps to what AI providers understand. */
export const PRODUCT_CATEGORIES = [
  "t_shirts", "hoodies", "pullovers", "shirts", "jackets", "pants", "jeans",
  "shorts", "dresses", "skirts", "hats", "shoes", "accessories",
] as const;
export const ProductCategorySchema = z.enum(PRODUCT_CATEGORIES);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

/** Garment family used by try-on models (FASHN v1.6 uses tops / bottoms / one-pieces). */
export type GarmentFamily = "tops" | "bottoms" | "one-pieces" | "headwear" | "footwear" | "accessory";

export const TRYON_JOB_STATUSES = ["queued", "processing", "succeeded", "failed", "canceled"] as const;
export type TryOnJobStatus = (typeof TRYON_JOB_STATUSES)[number];

export const PLAN_IDS = ["starter", "pro", "business"] as const;
export const PlanIdSchema = z.enum(PLAN_IDS);
export type PlanId = z.infer<typeof PlanIdSchema>;

export const SUBSCRIPTION_STATUSES = ["trialing", "active", "past_due", "canceled", "incomplete"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const CREDIT_TX_TYPES = ["grant", "purchase", "reserve", "release", "consume", "admin_adjustment", "expire"] as const;
export type CreditTxType = (typeof CREDIT_TX_TYPES)[number];

/* ---------- Input schemas shared by web, API routes and mobile ---------- */

export const SignUpSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
  role: z.enum(["merchant", "customer"]),
  storeName: z.string().trim().max(80).optional(),
}).refine((v) => v.role !== "merchant" || (v.storeName && v.storeName.length >= 2), {
  message: "Enter your store name", path: ["storeName"],
});
export type SignUpInput = z.infer<typeof SignUpSchema>;

export const SignInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

const money = z.coerce.number().min(0, "Price can't be negative").max(1_000_000);

export const ProductInputSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(120),
  description: z.string().trim().max(4000).optional().default(""),
  category: ProductCategorySchema,
  price: money,
  currency: z.string().trim().length(3).toUpperCase().default("EUR"),
  externalUrl: z.string().trim().url("Enter a full link, starting with https://").optional().or(z.literal("")),
  status: z.enum(["draft", "active", "archived"]).default("draft"),
});
export type ProductInput = z.infer<typeof ProductInputSchema>;

export const VariantInputSchema = z.object({
  color: z.string().trim().max(40).optional(),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  size: z.string().trim().max(20).optional(),
  sku: z.string().trim().max(64).optional(),
  stock: z.coerce.number().int().min(0).default(0),
  priceOverride: money.optional(),
});
export type VariantInput = z.infer<typeof VariantInputSchema>;

export const TryOnRequestSchema = z.object({
  productId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  customerPhotoId: z.string().uuid(),
  consent: z.literal(true, { message: "Consent is required to process your photo" }),
});
export type TryOnRequest = z.infer<typeof TryOnRequestSchema>;

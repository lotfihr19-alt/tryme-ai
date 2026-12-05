import type { GarmentFamily, ProductCategory } from "@tryme/types";

/** Category labels and model families. Client-safe (no env, no zod). */
export const CATEGORY_META: Record<ProductCategory, { label: string; family: GarmentFamily; liveAr: boolean }> = {
  t_shirts: { label: "T-shirts", family: "tops", liveAr: true },
  hoodies: { label: "Hoodies", family: "tops", liveAr: true },
  pullovers: { label: "Pullovers", family: "tops", liveAr: true },
  shirts: { label: "Shirts", family: "tops", liveAr: true },
  jackets: { label: "Jackets", family: "tops", liveAr: true },
  pants: { label: "Pants", family: "bottoms", liveAr: false },
  jeans: { label: "Jeans", family: "bottoms", liveAr: false },
  shorts: { label: "Shorts", family: "bottoms", liveAr: false },
  dresses: { label: "Dresses", family: "one-pieces", liveAr: true },
  skirts: { label: "Skirts", family: "bottoms", liveAr: false },
  hats: { label: "Hats", family: "headwear", liveAr: false },
  shoes: { label: "Shoes", family: "footwear", liveAr: false },
  accessories: { label: "Accessories", family: "accessory", liveAr: false },
};

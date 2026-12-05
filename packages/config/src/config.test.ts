import { describe, expect, it } from "vitest";
import { PRODUCT_CATEGORIES, ProductContextSchema, SignUpSchema } from "@tryme/types";
import { CATEGORY_META, DEFAULT_PLANS, inferCategory, readServerEnv } from "./index";

describe("config", () => {
  it("has metadata for every category", () => {
    for (const c of PRODUCT_CATEGORIES) expect(CATEGORY_META[c]).toBeDefined();
  });
  it("ships the approved default plans, limited by website integrations", () => {
    expect(DEFAULT_PLANS.map((p) => [p.id, p.priceMonthlyCents, p.monthlyCredits, p.maxIntegrations])).toEqual([
      ["starter", 1900, 120, 1], ["pro", 4900, 300, 3], ["business", 9900, 650, 10],
    ]);
  });
  it("defaults to FASHN v1.6 and never requires keys to boot", () => {
    expect(readServerEnv({})).toMatchObject({ TRYON_PROVIDER: "fashn", FASHN_MODEL: "tryon-v1.6" });
  });
  it("validates merchant sign-up (no store fields)", () => {
    expect(SignUpSchema.safeParse({ fullName: "Ana", email: "a@b.co", password: "12345678" }).success).toBe(false);
    expect(SignUpSchema.safeParse({ fullName: "Ana", companyName: "Ana Paris", email: "A@B.co", password: "12345678" }).success).toBe(true);
  });
  it("accepts detected product context and rejects non-https images", () => {
    const base = { source: "json_ld", name: "Tee", pageUrl: "https://shop.test/p/tee", imageUrl: "https://cdn.shop.test/tee.jpg" } as const;
    expect(ProductContextSchema.parse(base)).toMatchObject({ variants: [] });
    expect(ProductContextSchema.safeParse({ ...base, imageUrl: "http://cdn.shop.test/tee.jpg" }).success).toBe(false);
    expect(ProductContextSchema.safeParse({ ...base, imageUrl: "javascript:alert(1)" }).success).toBe(false);
  });
  it("infers categories from product text", () => {
    expect(inferCategory("Blue Classic Shirt")).toBe("shirts");
    expect(inferCategory("Marathon hoodie")).toBe("hoodies");
    expect(inferCategory("T-shirt dress")).toBe("dresses");
    expect(inferCategory("Robe longue en lin")).toBe("dresses");
    expect(inferCategory("Slim fit jeans")).toBe("jeans");
    expect(inferCategory(undefined, "Mug")).toBeUndefined();
  });
});

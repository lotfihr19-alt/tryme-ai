import { describe, expect, it } from "vitest";
import { PRODUCT_CATEGORIES, SignUpSchema, ProductInputSchema } from "@tryme/types";
import { CATEGORY_META, DEFAULT_PLANS, readServerEnv } from "./index";

describe("config", () => {
  it("has metadata for every category in the spec", () => {
    for (const c of PRODUCT_CATEGORIES) expect(CATEGORY_META[c]).toBeDefined();
  });
  it("ships the approved default plans", () => {
    expect(DEFAULT_PLANS.map((p) => [p.id, p.priceMonthlyCents, p.monthlyCredits])).toEqual([
      ["starter", 1900, 120], ["pro", 4900, 300], ["business", 9900, 650],
    ]);
  });
  it("defaults to FASHN v1.6 and never requires keys to boot", () => {
    expect(readServerEnv({})).toMatchObject({ TRYON_PROVIDER: "fashn", FASHN_MODEL: "tryon-v1.6" });
  });
  it("validates sign-up and product input", () => {
    expect(SignUpSchema.safeParse({ fullName: "Ana", email: "a@b.co", password: "12345678", role: "merchant" }).success).toBe(false);
    expect(SignUpSchema.safeParse({ fullName: "Ana", email: "A@B.co", password: "12345678", role: "merchant", storeName: "Ana Shop" }).success).toBe(true);
    expect(ProductInputSchema.parse({ name: "Tee", category: "t_shirts", price: "19.9" })).toMatchObject({ price: 19.9, currency: "EUR", status: "draft" });
  });
});

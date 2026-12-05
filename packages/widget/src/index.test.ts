import { describe, expect, it } from "vitest";
import type { WidgetConfig } from "@tryme/types";
import type { DetectedProduct } from "./detect";
import { isEligible, resolveCategory } from "./index";

const cfg = (over: Partial<WidgetConfig> = {}) => ({ enabledCategories: ["shirts", "dresses"], defaultCategory: null, ...over }) as WidgetConfig;
const product = (over: Partial<DetectedProduct>) => ({ source: "json_ld", name: "Item", imageUrl: "https://x.test/a.jpg", pageUrl: "https://x.test/p", variants: [], ...over }) as DetectedProduct;

describe("button eligibility by category", () => {
  it("shows the button only for enabled categories", () => {
    expect(isEligible(product({ name: "Blue Classic Shirt" }), cfg())).toBe(true);
    expect(isEligible(product({ name: "Leather boots" }), cfg())).toBe(false);
    expect(resolveCategory(product({ name: "Thing", categoryHint: "Robes" }), cfg())).toBe("dresses");
  });
  it("falls back to the merchant default, then lets the AI decide", () => {
    expect(resolveCategory(product({ name: "Model 7" }), cfg({ defaultCategory: "shirts" }))).toBe("shirts");
    expect(isEligible(product({ name: "Model 7" }), cfg())).toBe(true);
  });
});

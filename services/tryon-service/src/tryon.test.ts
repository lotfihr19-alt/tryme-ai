import { describe, expect, it } from "vitest";
import type { ProviderStatus, TryOnProvider } from "@tryme/ai-engine";
import { reserve, consume, release, type Wallet } from "@tryme/billing";
import type { GarmentFamily, ProductCategory } from "@tryme/types";
import { type StartTryOnRequest, type TryOnDeps, type TryOnJob, TryOnError, advanceJob, startTryOn } from "./index";

function setup(opts: { statuses?: ProviderStatus[]; submitFails?: boolean; balance?: number; supports?: GarmentFamily[] } = {}) {
  const jobs = new Map<string, TryOnJob>();
  let wallet: Wallet = { balance: opts.balance ?? 5, reserved: 0 };
  const statuses = [...(opts.statuses ?? [])];
  const submitted: { garmentFamily: GarmentFamily; garmentImageUrl: string }[] = [];
  const provider: TryOnProvider = {
    id: "test", displayName: "Test",
    supports: (f) => (opts.supports ?? ["tops", "auto"]).includes(f),
    submit: async (input) => { if (opts.submitFails) throw new Error("network down"); submitted.push(input); return { providerJobId: "p1" }; },
    getStatus: async () => statuses.shift() ?? { state: "processing" },
  };
  const deps: TryOnDeps = {
    provider,
    repo: {
      createJob: async (j) => { const job = { ...j, id: `job${jobs.size + 1}` }; jobs.set(job.id, job); return job; },
      updateJob: async (id, patch) => { const j = { ...jobs.get(id)!, ...patch }; jobs.set(id, j); return j; },
      getJob: async (id) => jobs.get(id) ?? null,
      reserveCredits: async (_m, _j, n) => { wallet = reserve(wallet, n); },
      settleCredits: async (_j, outcome) => { wallet = outcome === "consume" ? consume(wallet) : release(wallet); },
    },
    storage: {
      signedUrl: async (b, p) => `https://signed/${b}/${p}`,
      persistResult: async (m, j, i) => `${m}/${j}/${i}.jpg`,
    },
  };
  return { deps, wallet: () => wallet, submitted };
}

const req = (over: Partial<StartTryOnRequest> = {}): StartTryOnRequest => ({
  merchantId: "m1", integrationId: "i1", tryonSessionId: "s1", productName: "Blue Classic Shirt",
  garmentImageUrl: "https://cdn.shopify.com/s/files/shirt.jpg", category: "shirts" as ProductCategory,
  enabledCategories: ["shirts", "t_shirts"], personImagePath: "m1/s1/a.jpg", consentAt: "2026-12-05T10:00:00Z", source: "widget",
  ...over,
});

describe("photo try-on from a detected product page", () => {
  it("uses the merchant's own product image and charges one credit on success", async () => {
    const t = setup({ statuses: [{ state: "pending" }, { state: "succeeded", outputUrls: ["https://cdn/x.jpg"] }] });
    const job = await startTryOn(t.deps, req());
    expect(job.status).toBe("processing");
    expect(t.submitted[0]).toMatchObject({ garmentImageUrl: "https://cdn.shopify.com/s/files/shirt.jpg", garmentFamily: "tops" });
    expect(t.wallet()).toEqual({ balance: 5, reserved: 1 });
    expect((await advanceJob(t.deps, job.id)).status).toBe("processing");
    const done = await advanceJob(t.deps, job.id);
    expect(done).toMatchObject({ status: "succeeded", resultPaths: ["m1/job1/0.jpg"] });
    expect(t.wallet()).toEqual({ balance: 4, reserved: 0 });
  });

  it("lets the model auto-detect when the page has no category", async () => {
    const t = setup();
    await startTryOn(t.deps, req({ category: undefined }));
    expect(t.submitted[0]?.garmentFamily).toBe("auto");
  });

  it("does not charge when the provider fails or submit fails", async () => {
    const t = setup({ statuses: [{ state: "failed", error: { code: "PoseError", message: "No pose", retryable: false, userFixable: true } }] });
    const job = await startTryOn(t.deps, req());
    expect(await advanceJob(t.deps, job.id)).toMatchObject({ status: "failed", errorCode: "PoseError" });
    expect(t.wallet()).toEqual({ balance: 5, reserved: 0 });
    const t2 = setup({ submitFails: true });
    expect((await startTryOn(t2.deps, req())).status).toBe("failed");
    expect(t2.wallet()).toEqual({ balance: 5, reserved: 0 });
  });

  it("requires consent, https images, an enabled and supported category", async () => {
    await expect(startTryOn(setup().deps, req({ consentAt: null }))).rejects.toMatchObject({ code: "consent_required" });
    await expect(startTryOn(setup().deps, req({ garmentImageUrl: "http://x.test/a.jpg" }))).rejects.toMatchObject({ code: "bad_product_image" });
    await expect(startTryOn(setup().deps, req({ category: "dresses" }))).rejects.toMatchObject({ code: "category_disabled" });
    await expect(startTryOn(setup({ supports: ["auto"] }).deps, req())).rejects.toBeInstanceOf(TryOnError);
  });

  it("stops when the merchant is out of credits", async () => {
    await expect(startTryOn(setup({ balance: 0 }).deps, req())).rejects.toThrow(/Not enough credits/);
  });
});

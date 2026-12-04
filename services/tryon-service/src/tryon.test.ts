import { describe, expect, it } from "vitest";
import type { ProviderStatus, TryOnProvider } from "@tryme/ai-engine";
import { reserve, consume, release, type Wallet } from "@tryme/billing";
import { type TryOnDeps, type TryOnJob, TryOnError, advanceJob, startTryOn } from "./index";

function setup(opts: { statuses?: ProviderStatus[]; submitFails?: boolean; consent?: boolean; balance?: number; category?: "t_shirts" | "shoes" } = {}) {
  const jobs = new Map<string, TryOnJob>();
  let wallet: Wallet = { balance: opts.balance ?? 5, reserved: 0 };
  const statuses = [...(opts.statuses ?? [])];
  const provider: TryOnProvider = {
    id: "test", displayName: "Test",
    supports: (f) => f === "tops",
    submit: async () => { if (opts.submitFails) throw new Error("network down"); return { providerJobId: "p1" }; },
    getStatus: async () => statuses.shift() ?? { state: "processing" },
  };
  const deps: TryOnDeps = {
    provider,
    repo: {
      getProduct: async (id) => ({ id, storeId: "s1", category: opts.category ?? "t_shirts", primaryImagePath: "s1/p1/a.jpg" }),
      getCustomerPhoto: async (id) => ({ id, path: "anon/x/a.jpg", consentAt: opts.consent === false ? null : "2026-01-01" }),
      createJob: async (j) => { const job = { ...j, id: `job${jobs.size + 1}` }; jobs.set(job.id, job); return job; },
      updateJob: async (id, patch) => { const j = { ...jobs.get(id)!, ...patch }; jobs.set(id, j); return j; },
      getJob: async (id) => jobs.get(id) ?? null,
      reserveCredits: async (_s, _j, n) => { wallet = reserve(wallet, n); },
      settleCredits: async (_s, _j, outcome) => { wallet = outcome === "consume" ? consume(wallet) : release(wallet); },
    },
    storage: {
      signedUrl: async (b, p) => `https://signed/${b}/${p}`,
      persistResult: async (s, j, i) => `${s}/${j}/${i}.jpg`,
    },
  };
  return { deps, wallet: () => wallet };
}

const req = { productId: "11111111-1111-1111-1111-111111111111", customerPhotoId: "22222222-2222-2222-2222-222222222222" };

describe("photo try-on flow", () => {
  it("charges exactly one credit when the result arrives", async () => {
    const t = setup({ statuses: [{ state: "pending" }, { state: "succeeded", outputUrls: ["https://cdn/x.jpg"] }] });
    const job = await startTryOn(t.deps, req);
    expect(job.status).toBe("processing");
    expect(t.wallet()).toEqual({ balance: 5, reserved: 1 });
    expect((await advanceJob(t.deps, job.id)).status).toBe("processing");
    const done = await advanceJob(t.deps, job.id);
    expect(done).toMatchObject({ status: "succeeded", resultPaths: ["s1/job1/0.jpg"] });
    expect(t.wallet()).toEqual({ balance: 4, reserved: 0 });
  });

  it("does not charge when the provider fails", async () => {
    const t = setup({ statuses: [{ state: "failed", error: { code: "PoseError", message: "No pose", retryable: false, userFixable: true } }] });
    const job = await startTryOn(t.deps, req);
    const done = await advanceJob(t.deps, job.id);
    expect(done).toMatchObject({ status: "failed", errorCode: "PoseError" });
    expect(t.wallet()).toEqual({ balance: 5, reserved: 0 });
  });

  it("does not charge when submit fails", async () => {
    const t = setup({ submitFails: true });
    const job = await startTryOn(t.deps, req);
    expect(job.status).toBe("failed");
    expect(t.wallet()).toEqual({ balance: 5, reserved: 0 });
  });

  it("requires consent and a supported category", async () => {
    await expect(startTryOn(setup({ consent: false }).deps, req)).rejects.toMatchObject({ code: "consent_required" });
    await expect(startTryOn(setup({ category: "shoes" }).deps, req)).rejects.toBeInstanceOf(TryOnError);
  });

  it("stops when the store is out of credits", async () => {
    await expect(startTryOn(setup({ balance: 0 }).deps, req)).rejects.toThrow(/Not enough credits/);
  });
});

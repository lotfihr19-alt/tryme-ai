import { describe, expect, it, vi } from "vitest";
import { FashnProvider, ProviderNotConfiguredError, ProviderRequestError, UnsupportedCategoryError, createTryOnProvider, providerStatus } from "./index";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const input = { personImageUrl: "https://s/p.jpg", garmentImageUrl: "https://s/g.jpg", garmentFamily: "tops" as const, jobId: "j1" };

describe("FASHN provider", () => {
  it("refuses to start without an API key (no fake fallback)", () => {
    expect(() => createTryOnProvider({ TRYON_PROVIDER: "fashn" })).toThrow(ProviderNotConfiguredError);
    expect(providerStatus({}).configured).toBe(false);
  });

  it("submits a v1.6 run with bearer auth and category", async () => {
    const f = vi.fn(async () => json({ id: "pred_1", error: null }));
    const p = new FashnProvider({ apiKey: "test_key_123", fetch: f });
    await expect(p.submit(input)).resolves.toEqual({ providerJobId: "pred_1" });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.fashn.ai/v1/run");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer test_key_123");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model_name: "tryon-v1.6", inputs: { category: "tops", model_image: "https://s/p.jpg", garment_image: "https://s/g.jpg" } });
  });

  it("uses product_image for tryon-max and supports shoes", () => {
    const p = new FashnProvider({ apiKey: "test_key_123", model: "tryon-max" });
    expect(p.supports("footwear")).toBe(true);
    expect(p.buildRunBody({ ...input, garmentFamily: "footwear" })).toMatchObject({ model_name: "tryon-max", inputs: { product_image: "https://s/g.jpg" } });
  });

  it("v1.6 rejects shoes, hats and accessories", () => {
    const p = new FashnProvider({ apiKey: "test_key_123" });
    expect(p.supports("footwear")).toBe(false);
    expect(() => p.buildRunBody({ ...input, garmentFamily: "headwear" })).toThrow(UnsupportedCategoryError);
  });

  it("maps statuses", async () => {
    const seq = [
      json({ id: "x", status: "in_queue" }),
      json({ id: "x", status: "processing" }),
      json({ id: "x", status: "completed", output: ["https://cdn.fashn.ai/x/output_0.jpeg"] }, 200, { "x-fashn-credits-used": "1" }),
      json({ id: "x", status: "failed", error: { name: "PoseError", message: "No pose" } }),
    ];
    const p = new FashnProvider({ apiKey: "test_key_123", fetch: async () => seq.shift()! });
    expect((await p.getStatus("x")).state).toBe("pending");
    expect((await p.getStatus("x")).state).toBe("processing");
    expect(await p.getStatus("x")).toEqual({ state: "succeeded", outputUrls: ["https://cdn.fashn.ai/x/output_0.jpeg"], providerCreditsUsed: 1 });
    expect(await p.getStatus("x")).toMatchObject({ state: "failed", error: { code: "PoseError", userFixable: true } });
  });

  it("turns HTTP errors into typed errors", async () => {
    const p = new FashnProvider({ apiKey: "bad_key_123", fetch: async () => json({ error: "UnauthorizedAccess", message: "Unauthorized: Invalid token" }, 401) });
    await expect(p.submit(input)).rejects.toBeInstanceOf(ProviderRequestError);
    const p2 = new FashnProvider({ apiKey: "key_123456", fetch: async () => json({ message: "slow down" }, 429) });
    await expect(p2.submit(input)).rejects.toMatchObject({ providerError: { retryable: true } });
  });
});

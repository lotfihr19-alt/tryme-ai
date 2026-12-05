import type { GarmentFamily } from "@tryme/types";
import {
  type FetchLike, type ProviderError, type ProviderStatus, type TryOnInput, type TryOnProvider,
  ProviderNotConfiguredError, ProviderRequestError, UnsupportedCategoryError,
} from "./types";

/**
 * FASHN API adapter (https://docs.fashn.ai).
 * POST {base}/v1/run  { model_name, inputs }  -> { id, error }
 * GET  {base}/v1/status/{id}                  -> { id, status, output?, error? }
 * Status values: starting | in_queue | processing | completed | failed | canceled.
 * tryon-v1.6 supports tops / bottoms / one-pieces. tryon-max (preview) also
 * covers shoes, hats and accessories and takes `product_image` instead of `garment_image`.
 * Failed predictions are not billed by FASHN.
 */
export type FashnModel = "tryon-v1.6" | "tryon-max";

export interface FashnOptions {
  apiKey?: string;
  model?: FashnModel;
  baseUrl?: string;
  fetch?: FetchLike;
}

const V16_FAMILIES: Record<string, "tops" | "bottoms" | "one-pieces" | "auto"> = {
  tops: "tops", bottoms: "bottoms", "one-pieces": "one-pieces", auto: "auto",
};

const USER_FIXABLE = new Set(["ImageLoadError", "NSFWError", "PoseError", "PhotoTypeError", "InputValidationError"]);

export class FashnProvider implements TryOnProvider {
  readonly id = "fashn";
  readonly displayName = "FASHN";
  private readonly apiKey: string;
  private readonly model: FashnModel;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(opts: FashnOptions) {
    if (!opts.apiKey) throw new ProviderNotConfiguredError("fashn", "FASHN_API_KEY is missing");
    this.apiKey = opts.apiKey;
    this.model = opts.model ?? "tryon-v1.6";
    this.baseUrl = (opts.baseUrl ?? "https://api.fashn.ai").replace(/\/$/, "");
    this.fetchImpl = opts.fetch ?? ((u, i) => fetch(u, i));
  }

  supports(family: GarmentFamily): boolean {
    return this.model === "tryon-max" ? true : family in V16_FAMILIES;
  }

  buildRunBody(input: TryOnInput) {
    if (!this.supports(input.garmentFamily)) throw new UnsupportedCategoryError(this.id, input.garmentFamily);
    if (this.model === "tryon-max") {
      return {
        model_name: "tryon-max",
        inputs: {
          model_image: input.personImageUrl,
          product_image: input.garmentImageUrl,
          prompt: input.hint ?? "",
          output_format: "jpeg",
          num_images: 1,
        },
      };
    }
    return {
      model_name: "tryon-v1.6",
      inputs: {
        model_image: input.personImageUrl,
        garment_image: input.garmentImageUrl,
        category: V16_FAMILIES[input.garmentFamily],
        garment_photo_type: "auto",
        moderation_level: "conservative",
        mode: "balanced",
        num_samples: 1,
        output_format: "jpeg",
      },
    };
  }

  async submit(input: TryOnInput) {
    const res = await this.request("/v1/run", { method: "POST", body: JSON.stringify(this.buildRunBody(input)) });
    const data = (await res.json().catch(() => ({}))) as { id?: string; error?: unknown; message?: string };
    if (!res.ok || !data.id) throw new ProviderRequestError(mapHttpError(res.status, data), res.status);
    return { providerJobId: data.id };
  }

  async getStatus(providerJobId: string): Promise<ProviderStatus> {
    const res = await this.request(`/v1/status/${encodeURIComponent(providerJobId)}`, { method: "GET" });
    const data = (await res.json().catch(() => ({}))) as {
      status?: string; output?: string[]; error?: { name?: string; message?: string } | string | null; message?: string;
    };
    if (!res.ok) throw new ProviderRequestError(mapHttpError(res.status, data), res.status);
    const used = Number(res.headers.get("x-fashn-credits-used"));
    const providerCreditsUsed = Number.isFinite(used) && used > 0 ? used : undefined;
    switch (data.status) {
      case "starting":
      case "in_queue":
        return { state: "pending" };
      case "processing":
        return { state: "processing" };
      case "completed":
        return { state: "succeeded", outputUrls: data.output ?? [], providerCreditsUsed };
      case "canceled":
        return { state: "canceled" };
      case "failed": {
        const e = typeof data.error === "object" && data.error ? data.error : {};
        const code = e.name ?? "PipelineError";
        return {
          state: "failed",
          error: { code, message: e.message ?? "Generation failed", retryable: code === "PipelineError", userFixable: USER_FIXABLE.has(code) },
        };
      }
      default:
        return { state: "failed", error: { code: "UnknownStatus", message: `Unexpected status "${data.status}"`, retryable: true, userFixable: false } };
    }
  }

  private request(path: string, init: RequestInit) {
    return this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
    });
  }
}

function mapHttpError(status: number, data: { error?: unknown; message?: string }): ProviderError {
  const code = typeof data.error === "string" ? data.error : `HTTP_${status}`;
  return {
    code,
    message: data.message ?? `FASHN request failed (${status})`,
    retryable: status === 429 || status >= 500,
    userFixable: false,
  };
}

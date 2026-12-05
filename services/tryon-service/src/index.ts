import { CATEGORY_META, CREDITS_PER_TRYON } from "@tryme/config";
import { ProviderRequestError, type ProviderStatus, type TryOnProvider, UnsupportedCategoryError } from "@tryme/ai-engine";
import type { GarmentFamily, ProductCategory, TryOnJobStatus } from "@tryme/types";

/**
 * Photo try-on orchestration for the add-on widget and the developer API.
 *
 * The garment comes from the merchant's own product page (a temporary product context):
 * TRYON AI never stores a catalogue. The shopper photo sits in a private bucket and is
 * passed to the provider as a short-lived signed URL.
 *
 * Credit invariant: credits are RESERVED when a job starts, CONSUMED only when the provider
 * returns a result, and RELEASED on any failure or cancel.
 */
export interface TryOnJob {
  id: string;
  merchantId: string;
  integrationId: string;
  tryonSessionId?: string;
  productContextId?: string;
  productName: string;
  category?: ProductCategory;
  garmentImageUrl: string;
  personImagePath: string;
  status: TryOnJobStatus;
  provider: string;
  providerJobId?: string;
  creditsReserved: number;
  source: "widget" | "api";
  errorCode?: string;
  errorMessage?: string;
  resultPaths?: string[];
}

export interface TryOnDeps {
  provider: TryOnProvider;
  repo: {
    createJob(job: Omit<TryOnJob, "id">): Promise<TryOnJob>;
    updateJob(id: string, patch: Partial<TryOnJob>): Promise<TryOnJob>;
    getJob(id: string): Promise<TryOnJob | null>;
    /** Atomic: throws when not enough credits. */
    reserveCredits(merchantId: string, jobId: string, amount: number): Promise<void>;
    settleCredits(jobId: string, outcome: "consume" | "release"): Promise<void>;
  };
  storage: {
    signedUrl(bucket: "tryon-inputs", path: string, ttlSeconds: number): Promise<string>;
    /** Copy a provider output into our private bucket and return its storage path. */
    persistResult(merchantId: string, jobId: string, index: number, sourceUrl: string): Promise<string>;
  };
}

export class TryOnError extends Error {
  constructor(public readonly code: string, message: string, public readonly httpStatus = 400) {
    super(message);
    this.name = "TryOnError";
  }
}

export interface StartTryOnRequest {
  merchantId: string;
  integrationId: string;
  tryonSessionId?: string;
  productContextId?: string;
  productName: string;
  garmentImageUrl: string;
  category?: ProductCategory;
  /** Categories the merchant enabled for this website. */
  enabledCategories: readonly ProductCategory[];
  personImagePath: string;
  consentAt: string | null;
  source: "widget" | "api";
}

export function garmentFamilyFor(category: ProductCategory | undefined): GarmentFamily {
  return category ? CATEGORY_META[category].family : "auto";
}

export async function startTryOn(deps: TryOnDeps, req: StartTryOnRequest): Promise<TryOnJob> {
  if (!req.consentAt) throw new TryOnError("consent_required", "Please agree to photo processing first.", 403);
  if (!/^https:\/\//.test(req.garmentImageUrl)) throw new TryOnError("bad_product_image", "The product image must be served over https.", 422);
  if (req.category && !req.enabledCategories.includes(req.category)) {
    throw new TryOnError("category_disabled", `Try-on isn't enabled for ${CATEGORY_META[req.category].label.toLowerCase()} on this website.`, 422);
  }
  const family = garmentFamilyFor(req.category);
  if (!deps.provider.supports(family)) {
    const label = req.category ? CATEGORY_META[req.category].label : "This product";
    throw new TryOnError("unsupported_category", `${label} can't be tried on with the current AI model yet.`, 422);
  }

  let job = await deps.repo.createJob({
    merchantId: req.merchantId, integrationId: req.integrationId, tryonSessionId: req.tryonSessionId,
    productContextId: req.productContextId, productName: req.productName, category: req.category,
    garmentImageUrl: req.garmentImageUrl, personImagePath: req.personImagePath,
    status: "queued", provider: deps.provider.id, creditsReserved: 0, source: req.source,
  });

  await deps.repo.reserveCredits(req.merchantId, job.id, CREDITS_PER_TRYON);
  job = await deps.repo.updateJob(job.id, { creditsReserved: CREDITS_PER_TRYON });

  try {
    const personImageUrl = await deps.storage.signedUrl("tryon-inputs", req.personImagePath, 600);
    const { providerJobId } = await deps.provider.submit({ personImageUrl, garmentImageUrl: req.garmentImageUrl, garmentFamily: family, jobId: job.id });
    return await deps.repo.updateJob(job.id, { status: "processing", providerJobId });
  } catch (e) {
    await deps.repo.settleCredits(job.id, "release");
    const code = e instanceof ProviderRequestError ? e.providerError.code : e instanceof UnsupportedCategoryError ? "unsupported_category" : "submit_failed";
    return deps.repo.updateJob(job.id, { status: "failed", errorCode: code, errorMessage: (e as Error).message });
  }
}

/** Poll the provider once and move the job forward. Safe to call repeatedly. */
export async function advanceJob(deps: TryOnDeps, jobId: string): Promise<TryOnJob> {
  const job = await deps.repo.getJob(jobId);
  if (!job) throw new TryOnError("job_not_found", "Try-on not found.", 404);
  if (job.status !== "processing" || !job.providerJobId) return job;

  let status: ProviderStatus;
  try {
    status = await deps.provider.getStatus(job.providerJobId);
  } catch (e) {
    if (e instanceof ProviderRequestError && e.providerError.retryable) return job; // try again next tick
    status = { state: "failed", error: { code: "status_failed", message: (e as Error).message, retryable: false, userFixable: false } };
  }

  if (status.state === "pending" || status.state === "processing") return job;

  if (status.state === "succeeded" && status.outputUrls && status.outputUrls.length > 0) {
    try {
      const resultPaths = await Promise.all(status.outputUrls.map((u, i) => deps.storage.persistResult(job.merchantId, job.id, i, u)));
      await deps.repo.settleCredits(job.id, "consume");
      return deps.repo.updateJob(job.id, { status: "succeeded", resultPaths });
    } catch (e) {
      await deps.repo.settleCredits(job.id, "release");
      return deps.repo.updateJob(job.id, { status: "failed", errorCode: "persist_failed", errorMessage: (e as Error).message });
    }
  }

  await deps.repo.settleCredits(job.id, "release");
  return deps.repo.updateJob(job.id, {
    status: status.state === "canceled" ? "canceled" : "failed",
    errorCode: status.error?.code ?? "no_output",
    errorMessage: status.error?.message ?? "The AI returned no image.",
  });
}

/** Message safe to show a shopper for a provider error code. */
export function shopperMessage(code: string | undefined): string {
  switch (code) {
    case "PoseError": return "We couldn't see your body clearly. Try a front-facing photo where you're standing straight.";
    case "PhotoTypeError": return "Please use a photo of a person, not a flat-lay or a product shot.";
    case "NSFWError": return "This photo can't be used. Please choose another one.";
    case "ImageLoadError": return "The product image couldn't be loaded. Please try again later.";
    case "insufficient_credits": return "Virtual try-on is temporarily unavailable on this store.";
    default: return "Something went wrong while creating your try-on. Please try again.";
  }
}

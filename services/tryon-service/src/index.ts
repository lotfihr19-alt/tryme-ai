import { CATEGORY_META, CREDITS_PER_TRYON } from "@tryme/config";
import { ProviderRequestError, type ProviderStatus, type TryOnProvider, UnsupportedCategoryError } from "@tryme/ai-engine";
import type { ProductCategory, TryOnJobStatus } from "@tryme/types";

/**
 * Photo try-on orchestration. Storage, DB and provider are injected so the
 * flow is testable and the queue (BullMQ / Supabase cron) can call `advanceJob`.
 *
 * Credit invariant: credits are RESERVED when a job starts, CONSUMED only when
 * the provider returns a result, and RELEASED on any failure or cancel.
 */
export interface TryOnJob {
  id: string;
  storeId: string;
  productId: string;
  customerPhotoId: string;
  status: TryOnJobStatus;
  provider: string;
  providerJobId?: string;
  creditsReserved: number;
  errorCode?: string;
  errorMessage?: string;
  resultPaths?: string[];
}

export interface TryOnDeps {
  provider: TryOnProvider;
  repo: {
    getProduct(productId: string): Promise<{ id: string; storeId: string; category: ProductCategory; primaryImagePath: string } | null>;
    getCustomerPhoto(photoId: string): Promise<{ id: string; path: string; consentAt: string | null } | null>;
    createJob(job: Omit<TryOnJob, "id">): Promise<TryOnJob>;
    updateJob(id: string, patch: Partial<TryOnJob>): Promise<TryOnJob>;
    getJob(id: string): Promise<TryOnJob | null>;
    /** Atomic: throws InsufficientCreditsError when not enough credits. */
    reserveCredits(storeId: string, jobId: string, amount: number): Promise<void>;
    settleCredits(storeId: string, jobId: string, outcome: "consume" | "release"): Promise<void>;
  };
  storage: {
    signedUrl(bucket: "product-images" | "customer-photos", path: string, ttlSeconds: number): Promise<string>;
    /** Copy a provider output into our private bucket and return its storage path. */
    persistResult(storeId: string, jobId: string, index: number, sourceUrl: string): Promise<string>;
  };
}

export class TryOnError extends Error {
  constructor(public readonly code: string, message: string, public readonly httpStatus = 400) {
    super(message);
    this.name = "TryOnError";
  }
}

export async function startTryOn(deps: TryOnDeps, req: { productId: string; customerPhotoId: string }): Promise<TryOnJob> {
  const product = await deps.repo.getProduct(req.productId);
  if (!product) throw new TryOnError("product_not_found", "This product is not available.", 404);
  const photo = await deps.repo.getCustomerPhoto(req.customerPhotoId);
  if (!photo) throw new TryOnError("photo_not_found", "Upload your photo again.", 404);
  if (!photo.consentAt) throw new TryOnError("consent_required", "Please agree to photo processing first.", 403);

  const family = CATEGORY_META[product.category].family;
  if (!deps.provider.supports(family)) {
    throw new TryOnError("unsupported_category", `${CATEGORY_META[product.category].label} can't be tried on with the current AI model yet.`, 422);
  }

  let job = await deps.repo.createJob({
    storeId: product.storeId, productId: product.id, customerPhotoId: photo.id,
    status: "queued", provider: deps.provider.id, creditsReserved: 0,
  });

  await deps.repo.reserveCredits(product.storeId, job.id, CREDITS_PER_TRYON);
  job = await deps.repo.updateJob(job.id, { creditsReserved: CREDITS_PER_TRYON });

  try {
    const [personImageUrl, garmentImageUrl] = await Promise.all([
      deps.storage.signedUrl("customer-photos", photo.path, 600),
      deps.storage.signedUrl("product-images", product.primaryImagePath, 600),
    ]);
    const { providerJobId } = await deps.provider.submit({ personImageUrl, garmentImageUrl, garmentFamily: family, jobId: job.id });
    return await deps.repo.updateJob(job.id, { status: "processing", providerJobId });
  } catch (e) {
    await deps.repo.settleCredits(product.storeId, job.id, "release");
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
      const resultPaths = await Promise.all(status.outputUrls.map((u, i) => deps.storage.persistResult(job.storeId, job.id, i, u)));
      await deps.repo.settleCredits(job.storeId, job.id, "consume");
      return deps.repo.updateJob(job.id, { status: "succeeded", resultPaths });
    } catch (e) {
      await deps.repo.settleCredits(job.storeId, job.id, "release");
      return deps.repo.updateJob(job.id, { status: "failed", errorCode: "persist_failed", errorMessage: (e as Error).message });
    }
  }

  await deps.repo.settleCredits(job.storeId, job.id, "release");
  return deps.repo.updateJob(job.id, {
    status: status.state === "canceled" ? "canceled" : "failed",
    errorCode: status.error?.code ?? "no_output",
    errorMessage: status.error?.message ?? "The AI returned no image.",
  });
}

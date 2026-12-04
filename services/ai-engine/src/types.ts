import type { GarmentFamily } from "@tryme/types";

export interface TryOnInput {
  /** Short-lived signed URL (or data URI) of the person photo. */
  personImageUrl: string;
  /** Signed URL of the garment / product image. */
  garmentImageUrl: string;
  garmentFamily: GarmentFamily;
  /** Free-text hint, used by providers that accept prompts. */
  hint?: string;
  /** Idempotency / correlation id (our tryon_jobs.id). */
  jobId: string;
}

export type ProviderJobState = "pending" | "processing" | "succeeded" | "failed" | "canceled";

export interface ProviderError {
  code: string;
  message: string;
  /** Whether the same input may succeed if retried (e.g. a 5xx or rate limit). */
  retryable: boolean;
  /** Whether the end user can fix it (bad photo, no pose detected). */
  userFixable: boolean;
}

export interface ProviderStatus {
  state: ProviderJobState;
  outputUrls?: string[];
  error?: ProviderError;
  /** Provider-side cost for this prediction, when reported. */
  providerCreditsUsed?: number;
}

export interface TryOnProvider {
  readonly id: string;
  readonly displayName: string;
  supports(family: GarmentFamily): boolean;
  submit(input: TryOnInput): Promise<{ providerJobId: string }>;
  getStatus(providerJobId: string): Promise<ProviderStatus>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(public readonly providerId: string, detail: string) {
    super(`Try-on provider "${providerId}" is not configured: ${detail}`);
    this.name = "ProviderNotConfiguredError";
  }
}

export class ProviderRequestError extends Error {
  constructor(public readonly providerError: ProviderError, public readonly httpStatus?: number) {
    super(providerError.message);
    this.name = "ProviderRequestError";
  }
}

export class UnsupportedCategoryError extends Error {
  constructor(providerId: string, family: GarmentFamily) {
    super(`Provider "${providerId}" does not support ${family} try-on`);
    this.name = "UnsupportedCategoryError";
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

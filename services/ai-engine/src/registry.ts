import { FashnProvider, type FashnModel } from "./fashn";
import { type FetchLike, type TryOnProvider, ProviderNotConfiguredError } from "./types";

export interface ProviderEnv {
  [key: string]: string | undefined;
  TRYON_PROVIDER?: string;
  FASHN_API_KEY?: string;
  FASHN_MODEL?: string;
  FASHN_BASE_URL?: string;
}

/**
 * Single place that decides which provider serves try-ons.
 * Adding a provider = implement TryOnProvider + add a case here. Nothing else changes.
 * There is deliberately no "mock" provider: without credentials the app reports
 * that try-on is not configured instead of returning fake images.
 */
export function createTryOnProvider(env: ProviderEnv, fetchImpl?: FetchLike): TryOnProvider {
  const id = env.TRYON_PROVIDER ?? "fashn";
  switch (id) {
    case "fashn":
      return new FashnProvider({
        apiKey: env.FASHN_API_KEY,
        model: (env.FASHN_MODEL as FashnModel) ?? "tryon-v1.6",
        baseUrl: env.FASHN_BASE_URL,
        fetch: fetchImpl,
      });
    case "none":
      throw new ProviderNotConfiguredError("none", "TRYON_PROVIDER is set to none");
    default:
      throw new ProviderNotConfiguredError(id, "unknown provider id");
  }
}

export function providerStatus(env: ProviderEnv): { configured: boolean; provider: string; reason?: string } {
  try {
    const p = createTryOnProvider(env);
    return { configured: true, provider: p.id };
  } catch (e) {
    return { configured: false, provider: env.TRYON_PROVIDER ?? "fashn", reason: (e as Error).message };
  }
}

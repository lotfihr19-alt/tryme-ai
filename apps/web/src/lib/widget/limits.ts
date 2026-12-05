import "server-only";
import { MemoryRateLimitStore, type RateLimitRule, rateLimit } from "@tryme/integrations";

// One store per server instance. Swap for a Redis-backed RateLimitStore when running several instances.
const store = new MemoryRateLimitStore();

export async function limited(scope: string, key: string, rule: RateLimitRule) {
  const r = await rateLimit(store, `${scope}:${key}`, rule);
  return !r.ok;
}

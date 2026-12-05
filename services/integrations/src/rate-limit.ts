/**
 * Fixed-window rate limiter. In-memory by default (per server instance), which is enough
 * for a single instance and for tests. Production with several instances should pass a
 * shared store (Redis) implementing `RateLimitStore`.
 */
export interface RateLimitStore {
  incr(key: string, windowMs: number): Promise<{ count: number; resetAt: number }>;
}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly now: () => number = Date.now) {}
  async incr(key: string, windowMs: number) {
    const t = this.now();
    let e = this.hits.get(key);
    if (!e || e.resetAt <= t) {
      e = { count: 0, resetAt: t + windowMs };
      this.hits.set(key, e);
      if (this.hits.size > 50_000) for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
    }
    e.count += 1;
    return { ...e };
  }
}

export interface RateLimitRule { limit: number; windowMs: number }

export async function rateLimit(store: RateLimitStore, key: string, rule: RateLimitRule) {
  const { count, resetAt } = await store.incr(key, rule.windowMs);
  return { ok: count <= rule.limit, remaining: Math.max(0, rule.limit - count), resetAt };
}

/** Defaults for the public widget API. */
export const WIDGET_LIMITS = {
  configPerIp: { limit: 120, windowMs: 60_000 },
  sessionsPerIp: { limit: 30, windowMs: 60_000 },
  tryonsPerIp: { limit: 10, windowMs: 10 * 60_000 },
  pollPerIp: { limit: 240, windowMs: 60_000 },
  eventsPerIp: { limit: 300, windowMs: 60_000 },
} satisfies Record<string, RateLimitRule>;

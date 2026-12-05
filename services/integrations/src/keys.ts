import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const BASE62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Unbiased base62 string from crypto randomness. */
export function randomBase62(length: number): string {
  let out = "";
  while (out.length < length) {
    for (const b of randomBytes(length * 2)) {
      if (b < 248) out += BASE62[b % 62]; // 248 = 62 * 4, rejects the biased tail
      if (out.length === length) break;
    }
  }
  return out;
}

export const SITE_KEY_RE = /^pk_(live|test)_[A-Za-z0-9]{24}$/;
export const SECRET_KEY_RE = /^sk_(live|test)_[A-Za-z0-9]{40}$/;

/** Public site key used in the snippet. Not a secret. */
export const generateSiteKey = () => `pk_live_${randomBase62(24)}`;

export const hashSecret = (key: string) => createHash("sha256").update(key).digest("hex");

/**
 * Server-side secret key for the developer API. Shown to the merchant once;
 * only the prefix (for display and lookup) and a SHA-256 hash are stored.
 */
export function generateSecretKey() {
  const key = `sk_live_${randomBase62(40)}`;
  return { key, prefix: key.slice(0, 16), hash: hashSecret(key) };
}

export function secretMatches(key: string, storedHash: string): boolean {
  const a = Buffer.from(hashSecret(key), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

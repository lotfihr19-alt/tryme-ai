import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived bearer token handed to the widget after it opens a try-on session.
 * It binds the session to its integration and the origin it was opened from, so a
 * session id alone can't be replayed from another site. Format: base64url(json).base64url(hmac)
 */
export interface SessionClaims {
  sid: string; // tryon_sessions.id
  iid: string; // website_integrations.id
  mid: string; // merchant_accounts.id
  org: string; // origin hostname
  exp: number; // unix seconds
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signSessionToken(claims: Omit<SessionClaims, "exp">, secret: string, ttlSeconds = 60 * 60, now = Date.now()): string {
  if (!secret || secret.length < 32) throw new Error("WIDGET_SESSION_SECRET must be at least 32 characters");
  const body = b64(JSON.stringify({ ...claims, exp: Math.floor(now / 1000) + ttlSeconds }));
  const sig = b64(createHmac("sha256", secret).update(body).digest());
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | null | undefined, secret: string, now = Date.now()): SessionClaims | null {
  if (!token || !secret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const c = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionClaims;
    if (typeof c.exp !== "number" || c.exp * 1000 < now) return null;
    return c;
  } catch {
    return null;
  }
}

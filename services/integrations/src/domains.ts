/**
 * Domain allow-list rules for the widget. A request is served only when its Origin
 * matches a domain the merchant registered AND verified for that site key.
 */
export interface AllowedDomain {
  hostname: string;
  includeSubdomains: boolean;
  verified: boolean;
}

const HOST_RE = /^(localhost|([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63})$/;

/**
 * Accepts what merchants type ("https://www.Shop.com/products", "shop.com:443", "  shop.com ")
 * and returns a bare lowercase hostname, or null if it isn't a public hostname.
 * IP addresses are rejected: integrations are registered by domain name.
 */
export function normalizeHostname(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  let host: string;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).hostname;
  } catch {
    return null;
  }
  host = host.toLowerCase().replace(/\.$/, "");
  return HOST_RE.test(host) ? host : null;
}

/** Hostname of an Origin header ("https://shop.com" → "shop.com"); null when missing or opaque. */
export function originHostname(origin: string | null | undefined): string | null {
  if (!origin || origin === "null") return null;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && u.hostname === "localhost")) return null;
    return u.hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function hostMatches(host: string, d: Pick<AllowedDomain, "hostname" | "includeSubdomains">): boolean {
  const h = host.toLowerCase();
  const base = d.hostname.toLowerCase();
  if (h === base) return true;
  // "www." is always accepted for an apex domain, since stores are commonly served from both.
  if (h === `www.${base}`) return true;
  return d.includeSubdomains && h.endsWith(`.${base}`);
}

export type OriginCheck =
  | { ok: true; hostname: string; domain: AllowedDomain }
  | { ok: false; reason: "missing_origin" | "domain_not_registered" | "domain_not_verified" };

/**
 * `allowUnverified` is used only for read-only config (so the dashboard's install check
 * can see the widget loading); try-ons and credit use always require a verified domain.
 */
export function checkOrigin(origin: string | null | undefined, domains: AllowedDomain[], opts: { allowUnverified?: boolean } = {}): OriginCheck {
  const host = originHostname(origin);
  if (!host) return { ok: false, reason: "missing_origin" };
  const match = domains.find((d) => hostMatches(host, d));
  if (!match) return { ok: false, reason: "domain_not_registered" };
  if (!match.verified && !opts.allowUnverified) return { ok: false, reason: "domain_not_verified" };
  return { ok: true, hostname: host, domain: match };
}

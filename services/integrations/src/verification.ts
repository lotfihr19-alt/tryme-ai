import { lookup as dnsLookup, resolveTxt as dnsResolveTxt } from "node:dns";
import { request } from "node:https";
import { isIP } from "node:net";

/**
 * Domain ownership verification. A merchant proves they control a website by ANY of:
 *   1. html_snippet: the homepage HTML contains the widget snippet with their site key
 *      (installing the snippet IS the verification, so the common path is one step),
 *   2. meta_tag:     <meta name="tryon-site-verification" content="TOKEN">,
 *   3. dns_txt:      TXT record "tryon-site-verification=TOKEN" on the domain.
 * Shopify / WooCommerce plugins print the meta tag automatically.
 */
export type VerificationMethod = "html_snippet" | "meta_tag" | "dns_txt";

export interface VerificationDeps {
  fetchHtml(hostname: string): Promise<string>;
  resolveTxt(hostname: string): Promise<string[][]>;
}

export type VerificationResult =
  | { verified: true; method: VerificationMethod }
  | { verified: false; error: string };

export async function verifyDomain(hostname: string, expect: { siteKey: string; token: string }, deps: VerificationDeps = defaultVerificationDeps): Promise<VerificationResult> {
  const errors: string[] = [];
  try {
    const html = await deps.fetchHtml(hostname);
    if (htmlHasSiteKey(html, expect.siteKey)) return { verified: true, method: "html_snippet" };
    if (htmlHasMetaToken(html, expect.token)) return { verified: true, method: "meta_tag" };
    errors.push(`https://${hostname}/ loaded, but the snippet with your site key or the verification meta tag wasn't found in the page HTML`);
  } catch (e) {
    errors.push(`Couldn't load https://${hostname}/ (${(e as Error).message})`);
  }
  try {
    const records = await deps.resolveTxt(hostname);
    if (records.some((r) => r.join("").trim() === `tryon-site-verification=${expect.token}`)) return { verified: true, method: "dns_txt" };
    errors.push("no matching DNS TXT record");
  } catch {
    errors.push("no DNS TXT record");
  }
  return { verified: false, error: errors.join("; ") };
}

export function htmlHasSiteKey(html: string, siteKey: string): boolean {
  // data-site-key="pk_…" on any element (script tag, or a platform app's settings JSON).
  const k = escapeRe(siteKey);
  return new RegExp(`data-site-key\\s*=\\s*["']${k}["']`).test(html) || new RegExp(`["']siteKey["']\\s*:\\s*["']${k}["']`).test(html);
}

export function htmlHasMetaToken(html: string, token: string): boolean {
  const t = escapeRe(token);
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  return tags.some((tag) => /name\s*=\s*["']tryon-site-verification["']/i.test(tag) && new RegExp(`content\\s*=\\s*["']${t}["']`).test(tag));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------------- SSRF-safe fetch of a merchant homepage ---------------- */

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0)
      || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    if (x === "::" || x === "::1") return true;
    if (x.startsWith("::ffff:")) return isPrivateAddress(x.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(x) || x.startsWith("64:ff9b:") || x.startsWith("2001:db8");
  }
  return true;
}

const MAX_BYTES = 1_500_000;

function safeGet(url: URL, redirectsLeft: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (url.protocol !== "https:") return reject(new Error("only https is allowed"));
    const req = request(url, {
      method: "GET",
      timeout: 8000,
      headers: { "User-Agent": "TRYON-AI-Verifier/1.0", Accept: "text/html" },
      // Validate the address the socket actually connects to (defeats DNS rebinding).
      lookup: (hostname, options, cb) => {
        dnsLookup(hostname, { ...options, all: false }, (err, address, family) => {
          if (err) return cb(err, "", 4);
          if (isPrivateAddress(address as string)) return cb(new Error("resolves to a private address"), "", 4);
          cb(null, address as string, family as number);
        });
      },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) return reject(new Error("too many redirects"));
        const next = new URL(res.headers.location, url);
        return safeGet(next, redirectsLeft - 1).then(resolve, reject);
      }
      if (status !== 200) { res.resume(); return reject(new Error(`HTTP ${status}`)); }
      let size = 0;
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => {
        size += c.length;
        if (size > MAX_BYTES) { req.destroy(); resolve(Buffer.concat(chunks).toString("utf8")); return; }
        chunks.push(c);
      });
      res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("timed out")));
    req.on("error", reject);
    req.end();
  });
}

export const defaultVerificationDeps: VerificationDeps = {
  fetchHtml: (hostname) => safeGet(new URL(`https://${hostname}/`), 3),
  resolveTxt: (hostname) => new Promise((resolve, reject) => dnsResolveTxt(hostname, (e, r) => (e ? reject(e) : resolve(r)))),
};

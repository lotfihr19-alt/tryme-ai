import { describe, expect, it } from "vitest";
import {
  type IntegrationSettingsRow,
  MemoryRateLimitStore, SECRET_KEY_RE, SITE_KEY_RE, buildWidgetConfig, checkOrigin, generateSecretKey, generateSiteKey,
  htmlHasMetaToken, htmlHasSiteKey, htmlSnippet, isPrivateAddress, normalizeHostname, rateLimit, sanitizeSelectors,
  secretMatches, signSessionToken, verifyDomain, verifySessionToken,
} from "./index";

describe("keys", () => {
  it("generates public site keys and hashed secret keys", () => {
    expect(generateSiteKey()).toMatch(SITE_KEY_RE);
    const s = generateSecretKey();
    expect(s.key).toMatch(SECRET_KEY_RE);
    expect(s.key.startsWith(s.prefix)).toBe(true);
    expect(s.hash).not.toContain(s.key);
    expect(secretMatches(s.key, s.hash)).toBe(true);
    expect(secretMatches(`${s.key}x`, s.hash)).toBe(false);
  });
});

describe("domains", () => {
  it("normalises what merchants type", () => {
    expect(normalizeHostname("https://www.Shop.com/products/x?y=1")).toBe("www.shop.com");
    expect(normalizeHostname(" shop.com:443 ")).toBe("shop.com");
    expect(normalizeHostname("localhost")).toBe("localhost");
    expect(normalizeHostname("10.0.0.1")).toBeNull();
    expect(normalizeHostname("not a domain")).toBeNull();
  });
  const domains = [
    { hostname: "shop.com", includeSubdomains: false, verified: true },
    { hostname: "brand.fr", includeSubdomains: true, verified: false },
  ];
  it("serves only registered and verified origins", () => {
    expect(checkOrigin("https://shop.com", domains)).toMatchObject({ ok: true });
    expect(checkOrigin("https://www.shop.com", domains)).toMatchObject({ ok: true });
    expect(checkOrigin("https://eu.shop.com", domains)).toEqual({ ok: false, reason: "domain_not_registered" });
    expect(checkOrigin("https://shop.com.evil.io", domains)).toEqual({ ok: false, reason: "domain_not_registered" });
    expect(checkOrigin("https://evilshop.com", domains)).toEqual({ ok: false, reason: "domain_not_registered" });
    expect(checkOrigin("https://eu.brand.fr", domains)).toEqual({ ok: false, reason: "domain_not_verified" });
    expect(checkOrigin("https://eu.brand.fr", domains, { allowUnverified: true })).toMatchObject({ ok: true });
    expect(checkOrigin("http://shop.com", domains)).toEqual({ ok: false, reason: "missing_origin" });
    expect(checkOrigin(null, domains)).toEqual({ ok: false, reason: "missing_origin" });
  });
});

describe("session tokens", () => {
  const secret = "x".repeat(32);
  const claims = { sid: "s1", iid: "i1", mid: "m1", org: "shop.com" };
  it("round-trips and expires", () => {
    const t = signSessionToken(claims, secret, 60, 1_000_000);
    expect(verifySessionToken(t, secret, 1_000_000)).toMatchObject(claims);
    expect(verifySessionToken(t, secret, 1_000_000 + 61_000)).toBeNull();
    expect(verifySessionToken(t, "y".repeat(32), 1_000_000)).toBeNull();
    const [body] = t.split(".");
    const forged = `${Buffer.from(JSON.stringify({ ...claims, mid: "m2", exp: 9e9 })).toString("base64url")}.${t.split(".")[1]}`;
    expect(body).toBeTruthy();
    expect(verifySessionToken(forged, secret, 1_000_000)).toBeNull();
  });
  it("refuses weak secrets", () => {
    expect(() => signSessionToken(claims, "short")).toThrow();
  });
});

describe("rate limit", () => {
  it("blocks after the limit and resets after the window", async () => {
    let now = 0;
    const store = new MemoryRateLimitStore(() => now);
    const rule = { limit: 2, windowMs: 1000 };
    expect((await rateLimit(store, "ip", rule)).ok).toBe(true);
    expect((await rateLimit(store, "ip", rule)).ok).toBe(true);
    expect((await rateLimit(store, "ip", rule)).ok).toBe(false);
    now = 1001;
    expect((await rateLimit(store, "ip", rule)).ok).toBe(true);
  });
});

describe("domain verification", () => {
  const key = "pk_live_abcdefghijklmnopqrstuvwx";
  it("finds the installed snippet or the meta tag", () => {
    expect(htmlHasSiteKey(`<head>${htmlSnippet(key)}</head>`, key)).toBe(true);
    expect(htmlHasSiteKey(`<script>window.cfg={"siteKey":"${key}"}</script>`, key)).toBe(true);
    expect(htmlHasSiteKey(`<script data-site-key="pk_live_other"></script>`, key)).toBe(false);
    expect(htmlHasMetaToken(`<meta content="t0k" name="tryon-site-verification">`, "t0k")).toBe(true);
    expect(htmlHasMetaToken(`<meta name="description" content="t0k">`, "t0k")).toBe(false);
  });
  it("falls back to DNS TXT and explains failures", async () => {
    const ok = await verifyDomain("shop.com", { siteKey: key, token: "abc" }, {
      fetchHtml: async () => "<html></html>", resolveTxt: async () => [["tryon-site-verification=abc"]],
    });
    expect(ok).toEqual({ verified: true, method: "dns_txt" });
    const no = await verifyDomain("shop.com", { siteKey: key, token: "abc" }, {
      fetchHtml: async () => { throw new Error("HTTP 404"); }, resolveTxt: async () => [],
    });
    expect(no).toMatchObject({ verified: false });
    expect((no as { error: string }).error).toContain("HTTP 404");
  });
  it("blocks private addresses (SSRF guard)", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "::ffff:127.0.0.1"]) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ["8.8.8.8", "151.101.1.140", "2606:4700::1111"]) expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe("widget config", () => {
  it("applies plan limits and sanitises merchant input", () => {
    const cfg = buildWidgetConfig({ id: "i1", platform: "shopify" }, {
      button_label: "Try it on", button_placement: "after_add_to_cart", button_style: { background: "red", radius: 99 },
      accent_color: "#123456", theme: "auto", locale: "auto", show_branding: false, photo_enabled: true, live_ar_enabled: true,
      enabled_categories: ["shirts"], default_category: null, product_url_patterns: ["/products/"],
      selectors: { productName: "h1.title", price: "<script>", evil: "x" } as unknown as IntegrationSettingsRow["selectors"],
    }, { liveAr: false, removeBranding: false });
    expect(cfg.button).toMatchObject({ background: "#111111", radius: 32 });
    expect(cfg.modes).toEqual({ photo: true, liveAr: false });
    expect(cfg.showBranding).toBe(true);
    expect(cfg.selectors).toEqual({ productName: "h1.title" });
    expect(sanitizeSelectors(null)).toEqual({});
  });
});

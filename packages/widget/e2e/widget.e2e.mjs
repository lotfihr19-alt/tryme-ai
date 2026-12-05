// Real-browser test of widget.js on a Shopify-like product page served from ANOTHER origin
// than the TRYON AI API (so CORS, preflight and the no-cookie policy are exercised).
// The API is a mock that follows the real contract of /api/widget/v1/*.
//
//   node packages/widget/build.mjs && node packages/widget/e2e/widget.e2e.mjs
// Uses playwright-core with the system Chrome (CHROME_PATH, default /usr/bin/google-chrome).
// SHOTS=dir saves screenshots.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require("playwright-core")); } catch { ({ chromium } = require(join(process.env.NODE_PATH ?? "", "playwright"))); }

const here = dirname(fileURLToPath(import.meta.url));
const widget = readFileSync(resolve(here, "../../../apps/web/public/widget.js"));
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const SHOP = "http://localhost:4401", API = "http://127.0.0.1:4402";
const KEY = "pk_live_TestKeyTestKeyTestKey1234";
let passed = 0;
const ok = (cond, label) => { if (!cond) throw new Error(`FAIL: ${label}`); passed++; console.log(`ok - ${label}`); };

function png(w, h, rgb) {
  const t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const l = Buffer.alloc(4); l.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) row.set(rgb, 1 + x * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ih), chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk("IEND", Buffer.alloc(0))]);
}

const product = {
  id: 777, title: "Blue Classic Shirt", type: "Shirts", featured_image: `${SHOP}/img/blue.png`, options: ["Color", "Size"],
  variants: [
    { id: 1, title: "Blue / S", option1: "Blue", option2: "S", price: 5000, available: true, featured_image: { src: `${SHOP}/img/blue.png` } },
    { id: 2, title: "White / M", option1: "White", option2: "M", price: 5500, available: true, featured_image: { src: `${SHOP}/img/white.png` } },
  ],
};
const page = `<!doctype html><html><head><meta charset="utf-8"><title>Blue Classic Shirt – Look AI Demo Store</title>
<link rel="stylesheet" href="https://cdn.shopify.com/s/x.css">
<style>body{font-family:system-ui;margin:0}header{background:#111;color:#fff;padding:14px 24px}main{display:grid;grid-template-columns:1fr 1fr;gap:40px;padding:40px;max-width:1000px;margin:auto}
img.pdp{width:100%;background:#eef}button[name=add]{width:100%;height:46px;background:#111;color:#fff;border:0;border-radius:6px;font-weight:600}</style>
<script>window.Shopify={currency:{active:"USD"}};</script>
<script src="${API}/widget.js" data-site-key="${KEY}" async></script></head>
<body><header>Look AI Demo Store</header><main><img class="pdp" src="/img/blue.png" alt="">
<div><h1>Blue Classic Shirt</h1><p>$55.00</p>
<script type="application/json" data-product-json>${JSON.stringify(product)}</script>
<form action="/cart/add" method="post" id="cart"><input type="hidden" name="id" value="2"><button type="submit" name="add">Add to cart</button></form>
</div></main></body></html>`;

const shop = createServer((req, res) => {
  if (req.url.startsWith("/img/")) { res.writeHead(200, { "content-type": "image/png" }); return res.end(png(600, 800, req.url.includes("white") ? [240, 240, 240] : [60, 110, 200])); }
  res.writeHead(200, { "content-type": "text/html" }); res.end(page);
});

// ---- mock TRYON AI API (same contract as apps/web/src/app/api/widget/v1) ----
const seen = { events: [], session: null, origins: new Set(), cookies: 0, preflights: 0, polls: 0 };
const api = createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (origin) seen.origins.add(origin);
  if (req.headers.cookie) seen.cookies++;
  const cors = { "access-control-allow-origin": origin ?? "*", "access-control-allow-headers": "Authorization, Content-Type", "access-control-allow-methods": "GET, POST, OPTIONS", vary: "Origin" };
  const send = (status, body, type = "application/json") => { res.writeHead(status, { ...cors, "content-type": type }); res.end(type === "application/json" ? JSON.stringify(body) : body); };
  const body = await new Promise((r) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => r(Buffer.concat(c))); });
  const url = new URL(req.url, API);
  if (req.method === "OPTIONS") { seen.preflights++; return send(204, ""); }
  if (url.pathname === "/widget.js") return send(200, widget, "text/javascript");
  if (url.pathname === "/result.png") return send(200, png(600, 800, [230, 120, 90]), "image/png");
  if (url.pathname === "/api/widget/v1/config") {
    if (url.searchParams.get("key") !== KEY || origin !== SHOP) return send(403, { error: { code: "domain_not_registered", message: "nope" } });
    return send(200, { config: { integrationId: "i1", button: { label: "Try it on", placement: "after_add_to_cart", background: "#e5484d", color: "#ffffff", radius: 10, fullWidth: true },
      accentColor: "#e5484d", theme: "light", locale: "en", showBranding: true, modes: { photo: true, liveAr: true }, enabledCategories: ["shirts", "t_shirts"],
      defaultCategory: null, productUrlPatterns: ["/products/"], selectors: {}, platform: "shopify", consentTextVersion: "x" } });
  }
  if (url.pathname === "/api/widget/v1/sessions") { seen.session = JSON.parse(body.toString()); return send(201, { sessionId: "s1", token: "tok_123", category: "shirts" }); }
  if (url.pathname === "/api/widget/v1/tryons" && req.method === "POST") {
    if (req.headers.authorization !== "Bearer tok_123") return send(401, { error: { code: "invalid_session", message: "expired" } });
    seen.upload = { bytes: body.length, consent: body.toString("latin1").includes('name="consent"\r\n\r\ntrue') };
    return send(202, { jobId: "11111111-1111-1111-1111-111111111111", status: "processing" });
  }
  if (url.pathname.startsWith("/api/widget/v1/tryons/")) {
    seen.polls++;
    return send(200, seen.polls < 2 ? { jobId: "j", status: "processing" } : { jobId: "j", status: "succeeded", resultUrl: `${API}/result.png` });
  }
  if (url.pathname === "/api/widget/v1/events") { seen.events.push(JSON.parse(body.toString()).event); return send(204, ""); }
  send(404, { error: { code: "not_found" } });
});

await new Promise((r) => shop.listen(4401, r));
await new Promise((r) => api.listen(4402, "127.0.0.1", r));
const photo = join(tmpdir(), "shopper.png"); writeFileSync(photo, png(700, 1000, [200, 180, 170]));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 860 } });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`${SHOP}/products/blue-classic-shirt?variant=2`);
  const btn = p.locator('[data-tryon-ai="button"] button');
  await btn.waitFor({ timeout: 8000 });
  ok(await btn.textContent() === "Try it on", "Try-On button appears on the merchant's product page");
  ok(await p.evaluate(() => document.querySelector('[data-tryon-ai="button"]').previousElementSibling?.getAttribute("name") === "add"), "button is placed right after Add to cart");
  ok(await p.locator("#cart button[name=add]").isVisible(), "the store's own Add to cart button is untouched");
  if (SHOTS) await p.screenshot({ path: join(SHOTS, "1-product-page.png") });

  await btn.click();
  const dialog = p.locator('[data-tryon-ai="modal"] [role="dialog"]');
  await dialog.waitFor();
  ok((await dialog.textContent()).includes("Blue Classic Shirt") && (await dialog.textContent()).includes("Colour: White") && (await dialog.textContent()).includes("Size: M"), "modal shows the product with the selected colour and size");
  ok(p.url().startsWith(SHOP), "shopper stays on the merchant's website");
  await p.locator('[data-tryon-ai="modal"] .card').first().click();
  ok(await p.locator('[data-tryon-ai="modal"] .err').isVisible(), "consent is required before uploading");
  await p.locator('[data-tryon-ai="modal"] #consent').check();
  if (SHOTS) await dialog.screenshot({ path: join(SHOTS, "2-modal.png") });
  const [chooser] = await Promise.all([p.waitForEvent("filechooser"), p.locator('[data-tryon-ai="modal"] .card').first().click()]);
  await chooser.setFiles(photo);
  await p.locator('[data-tryon-ai="modal"] .compare').waitFor({ timeout: 15000 });
  ok(true, "AI result is shown inside the modal with a before/after slider");
  ok(seen.session?.product?.name === "Blue Classic Shirt" && seen.session.product.color === "White" && seen.session.product.size === "M"
    && seen.session.product.imageUrl === `${SHOP.replace("http:", "https:")}/img/white.png` && seen.session.product.source === "shopify" && seen.session.product.price === 55,
    "session carries the detected product context (Shopify variant, colour, size, image, price)");
  ok(seen.upload?.consent && seen.upload.bytes > 1000, "photo upload carries consent");
  ok(seen.cookies === 0, "no cookies are sent to the TRYON AI API");
  ok(seen.preflights > 0 && [...seen.origins].every((o) => o === SHOP), "cross-origin requests use CORS from the merchant's origin");
  if (SHOTS) await dialog.screenshot({ path: join(SHOTS, "3-result.png") });

  await p.locator('[data-tryon-ai="modal"] button.primary').click();
  await p.waitForTimeout(300);
  ok(await p.locator('[data-tryon-ai="modal"]').count() === 0, "Back to product closes the modal");
  ok(await p.evaluate(() => document.activeElement?.getAttribute("data-tryon-ai") === "button" && document.activeElement.shadowRoot.activeElement?.tagName === "BUTTON"), "focus returns to the Try-On button");

  await p.evaluate(() => history.pushState({}, "", "/collections/all"));
  await p.waitForTimeout(700);
  ok(await p.locator('[data-tryon-ai="button"]').count() === 0, "button is removed after client-side navigation to a non-product page");
  await p.evaluate(() => history.pushState({}, "", "/products/blue-classic-shirt"));
  await p.locator('[data-tryon-ai="button"] button').waitFor({ timeout: 3000 });
  ok(true, "button comes back on SPA navigation to a product page");

  await p.waitForTimeout(500);
  for (const e of ["widget_loaded", "product_detected", "button_shown", "button_clicked", "modal_opened", "tryon_started", "tryon_succeeded", "return_to_product"]) {
    ok(seen.events.includes(e), `analytics event ${e}`);
  }
  ok(errors.length === 0, `no page errors (${errors.join("; ")})`);

  // Unregistered site: config is refused, nothing is injected.
  const other = await ctx.newPage();
  await other.route(`${API}/api/widget/v1/config*`, (r) => r.fulfill({ status: 403, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: '{"error":{"code":"domain_not_registered","message":"x"}}' }));
  await other.goto(`${SHOP}/products/blue-classic-shirt`);
  await other.waitForTimeout(1200);
  ok(await other.locator('[data-tryon-ai="button"]').count() === 0, "no button when the domain isn't registered for the key");
  console.log(`\n${passed} checks passed`);
} finally {
  await browser.close(); shop.close(); api.close();
}

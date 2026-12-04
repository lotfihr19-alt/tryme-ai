// End-to-end smoke test against a running app + Supabase.
// Usage: BASE_URL=http://localhost:3000 SHOTS=./shots node apps/web/e2e/smoke.mjs
// Needs Playwright with Chromium (npm i -D playwright, or NODE_PATH pointing at a global install).
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const run = Date.now().toString(36);
let passed = 0;
const ok = (cond, label) => { if (!cond) throw new Error(`FAIL: ${label}`); passed++; console.log(`ok - ${label}`); };

function png(w, h, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) row.set([r, g, b], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: h }, (_, y) => { const rr = Buffer.from(row); if (y > h * 0.2 && y < h * 0.8) for (let x = Math.floor(w * 0.25); x < w * 0.75; x++) rr.set([30, 33, 48], 1 + x * 3); return rr; }));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const goodImg = join(tmpdir(), `tryme-${run}.png`); writeFileSync(goodImg, png(600, 800, [244, 240, 236]));
const tinyImg = join(tmpdir(), `tryme-${run}-tiny.png`); writeFileSync(tinyImg, png(120, 120, [200, 200, 200]));

const browser = await chromium.launch();
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: false }); };

async function signUp(page, { role, name, store, email }) {
  await page.goto(`${BASE}/signup${role === "customer" ? "?role=customer" : ""}`);
  await page.fill("#fullName", name);
  if (store) await page.fill("#storeName", store);
  await page.fill("#email", email);
  await page.fill("#password", "correct-horse-42");
  await page.click("button[type=submit]");
}

try {
  // Landing
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(BASE);
  ok((await page.locator("h1").innerText()).includes("see it on themselves"), "landing renders hero");
  ok(await page.locator("#pricing >> text=€49").count() > 0, "pricing shows spec plans");
  await shot(page, "01-landing");

  // Protected route redirects
  await page.goto(`${BASE}/dashboard`);
  ok(page.url().includes("/login?next=%2Fdashboard"), "dashboard requires login");

  // Validation errors
  await page.goto(`${BASE}/signup`);
  await page.click("button[type=submit]");
  await page.waitForSelector("[role=alert]");
  ok(await page.locator("text=Enter your name").count() === 1, "sign-up validates fields");

  // Merchant A
  const emailA = `amina-${run}@example.com`;
  await signUp(page, { role: "merchant", name: "Amina Haddad", store: "Amina Atelier", email: emailA });
  await page.waitForURL(`${BASE}/dashboard`);
  ok((await page.locator("h1").innerText()) === "Amina Atelier", "merchant lands on own dashboard");
  ok(await page.locator("text=AI try-on not connected").count() === 1, "dashboard says AI is not connected (no fake)");
  ok((await page.locator("section[aria-label='Key numbers']").innerText()).includes("20 available"), "trial credits shown");

  // Add product: bad image first, then good
  await page.goto(`${BASE}/dashboard/products/new`);
  await page.fill("#name", "Navy tailored blazer");
  await page.fill("#price", "139");
  await page.selectOption("#category", "jackets");
  await page.selectOption("#status", "active");
  await page.fill("#colors", "Navy, Sand");
  await page.fill("#sizes", "S, M, L");
  await page.fill("#stockPerVariant", "4");
  await page.setInputFiles("#images", tinyImg);
  await page.click("button[type=submit]");
  await page.waitForSelector("text=/Use at least 400/");
  ok(true, "tiny image rejected by server-side validation");
  await page.fill("#name", "Navy tailored blazer");
  await page.fill("#price", "139");
  await page.selectOption("#category", "jackets");
  await page.selectOption("#status", "active");
  await page.fill("#colors", "Navy, Sand");
  await page.fill("#sizes", "S, M, L");
  await page.fill("#stockPerVariant", "4");
  await page.setInputFiles("#images", goodImg);
  await shot(page, "03-add-product");
  await page.click("button[type=submit]");
  await page.waitForURL(/\/dashboard\/products\?created=1/);
  const row = await page.locator("tbody tr").first().innerText();
  ok(row.includes("Navy tailored blazer") && row.includes("Active") && row.includes("24"), "product saved with 6 variants x 4 stock");
  ok(await page.locator("tbody img").count() === 1, "product image uploaded to storage and shown");
  await shot(page, "04-products");

  // Settings
  await page.goto(`${BASE}/dashboard/settings`);
  await page.fill("#name", "Amina Atelier Paris");
  await page.click("button[type=submit]");
  await page.waitForSelector("text=Settings saved.");
  ok(true, "store settings save");

  await page.goto(`${BASE}/dashboard/credits`);
  ok((await page.locator("text=Trial credits").count()) === 1, "credit history shows trial grant");
  await page.goto(`${BASE}/dashboard`);
  await page.waitForSelector("section[aria-label='Key numbers']");
  await shot(page, "02-dashboard");
  await page.evaluate(() => { localStorage.setItem("tryme-theme", "dark"); });
  await page.reload();
  await page.waitForSelector("section[aria-label='Key numbers']");
  await shot(page, "05-dashboard-dark");
  await page.evaluate(() => { localStorage.setItem("tryme-theme", "light"); });
  await ctx.close();

  // Merchant B cannot see A's data
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 860 } });
  const pb = await ctxB.newPage();
  await signUp(pb, { role: "merchant", name: "Bilal K", store: "Bilal Denim", email: `bilal-${run}@example.com` });
  await pb.waitForURL(`${BASE}/dashboard`);
  await pb.goto(`${BASE}/dashboard/products`);
  ok(await pb.locator("text=Your catalogue is empty").count() === 1, "merchant B does not see merchant A's products");
  await ctxB.close();

  // Customer
  const ctxC = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pc = await ctxC.newPage();
  await signUp(pc, { role: "customer", name: "Chloe M", email: `chloe-${run}@example.com` });
  await pc.waitForURL(`${BASE}/account`);
  await pc.goto(`${BASE}/dashboard`);
  ok(pc.url().endsWith("/account"), "customer cannot open merchant dashboard");
  await pc.goto(BASE);
  await shot(pc, "06-landing-mobile");
  await ctxC.close();

  // Login: wrong then right
  const ctxL = await browser.newContext();
  const pl = await ctxL.newPage();
  await pl.goto(`${BASE}/login`);
  await pl.fill("#email", emailA);
  await pl.fill("#password", "wrong-password");
  await pl.click("button[type=submit]");
  await pl.waitForSelector("text=don't match");
  ok(true, "wrong password rejected");
  await pl.fill("#password", "correct-horse-42");
  await pl.click("button[type=submit]");
  await pl.waitForURL(`${BASE}/dashboard`);
  ok((await pl.locator("h1").innerText()) === "Amina Atelier Paris", "log in returns to dashboard");
  await pl.click("text=Log out");
  await pl.waitForURL(`${BASE}/`);
  await pl.goto(`${BASE}/dashboard`);
  ok(pl.url().includes("/login"), "log out ends the session");
  await ctxL.close();

  console.log(`\n${passed} checks passed`);
} finally {
  await browser.close();
}

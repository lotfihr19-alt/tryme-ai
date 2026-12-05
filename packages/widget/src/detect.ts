/**
 * Product detection on the merchant's EXISTING product page.
 *
 * Sources, highest priority first (field by field, the first non-empty value wins):
 *   1. js_api      – window.TryOnAI.setProduct({...}) called by the merchant's own code
 *   2. selectors   – CSS selectors the merchant configured in the dashboard (fallback for custom themes)
 *   3. shopify     – ShopifyAnalytics.meta.product, theme product JSON, the /cart/add form
 *   4. woocommerce – variations_form data, .product_title, gallery, attribute selects
 *   5. json_ld     – schema.org Product / ProductGroup (incl. @graph and hasVariant)
 *   6. open_graph  – og:title, og:image, product:price:*
 * Then the currently selected colour and size are read from the page's own option inputs.
 *
 * Nothing here is stored as a catalogue: the result is sent as a temporary product context
 * when the shopper opens the try-on.
 */
import type { DetectionSource, ProductContext, ProductVariant, WidgetSelectors } from "@tryme/types";

export type DetectedProduct = Omit<ProductContext, "variants"> & { variants: ProductVariant[] };

type Partial_ = Partial<Omit<DetectedProduct, "source">> & { source: DetectionSource };

export interface DetectOptions {
  selectors?: WidgetSelectors;
  /** Product set by the merchant through the JS API. */
  jsProduct?: Record<string, unknown> | null;
  /**
   * When true (plugins' setProductDefaults), the page's live colour/size inputs still win over
   * the JS product, because the plugin rendered it before the shopper picked a variation.
   */
  jsProductIsDefault?: boolean;
  /** Window globals (ShopifyAnalytics, meta) – injectable for tests. */
  globals?: Record<string, unknown>;
}

const COLOR_RE = /^(colou?r|couleur|farbe|colore|kleur|cor|shade|teinte)s?$/i;
const SIZE_RE = /^(size|taille|größe|grosse|taglia|talla|maat|tamanho|pointure)s?$/i;

/* ------------------------------ helpers ------------------------------ */

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim() || undefined;
const meta = (doc: Document, ...names: string[]) => {
  for (const n of names) {
    const el = doc.querySelector(`meta[property="${n}"], meta[name="${n}"], meta[itemprop="${n}"]`);
    const v = el?.getAttribute("content")?.trim();
    if (v) return v;
  }
  return undefined;
};

/** Absolute https URL, or undefined. Upgrades http and protocol-relative URLs. */
export function toHttpsUrl(raw: unknown, base: string): string | undefined {
  if (typeof raw !== "string" || !raw.trim() || raw.startsWith("data:")) return undefined;
  try {
    const u = new URL(raw.trim(), base);
    if (u.protocol === "http:") u.protocol = "https:";
    return u.protocol === "https:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

function toUrl(raw: unknown, base: string): string | undefined {
  if (typeof raw !== "string" || !raw.trim()) return undefined;
  try {
    const u = new URL(raw.trim(), base);
    return /^https?:$/.test(u.protocol) ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** "€1.299,00", "$50.00", "50", 5000 (Shopify cents when `cents`) → number */
export function parsePrice(raw: unknown, cents = false): number | undefined {
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? (cents ? raw / 100 : raw) : undefined;
  if (typeof raw !== "string") return undefined;
  let s = raw.replace(/[^\d.,]/g, "");
  if (!s) return undefined;
  const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? (cents ? n / 100 : n) : undefined;
}

const selectedOption = (s: HTMLSelectElement): HTMLOptionElement | undefined => {
  const opts = Array.from(s.options ?? s.querySelectorAll("option"));
  return opts.find((o) => o.value === s.value) ?? opts.find((o) => o.selected);
};

const asArray = <T,>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : undefined);

function imageFrom(v: unknown, base: string): string | undefined {
  for (const item of asArray(v as unknown)) {
    if (typeof item === "string") { const u = toHttpsUrl(item, base); if (u) return u; }
    else if (item && typeof item === "object") {
      const o = item as Record<string, unknown>;
      const u = toHttpsUrl(o.url ?? o.contentUrl ?? o.src, base);
      if (u) return u;
    }
  }
  return undefined;
}

/* ------------------------------ JSON-LD ------------------------------ */

function jsonLdNodes(doc: Document): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const visit = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!n || typeof n !== "object") return;
    const o = n as Record<string, unknown>;
    out.push(o);
    if (o["@graph"]) visit(o["@graph"]);
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try { visit(JSON.parse(s.textContent ?? "")); } catch { /* ignore malformed blocks */ }
  });
  return out;
}

const hasType = (o: Record<string, unknown>, t: string) => asArray(o["@type"] as string | string[]).some((x) => String(x).toLowerCase() === t.toLowerCase());

function offerPrice(offers: unknown): { price?: number; currency?: string; available?: boolean } {
  for (const item of asArray(offers as Record<string, unknown>)) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const price = parsePrice(o.price ?? o.lowPrice ?? (o.priceSpecification as Record<string, unknown> | undefined)?.price);
    if (price !== undefined) {
      return { price, currency: str(o.priceCurrency)?.toUpperCase(), available: typeof o.availability === "string" ? /InStock|PreOrder/i.test(o.availability) : undefined };
    }
  }
  return {};
}

export function fromJsonLd(doc: Document, base: string): Partial_ | null {
  const nodes = jsonLdNodes(doc);
  const node = nodes.find((n) => hasType(n, "ProductGroup")) ?? nodes.find((n) => hasType(n, "Product"));
  if (!node) return null;
  const variantsRaw = asArray(node.hasVariant as Record<string, unknown>[]).filter((v) => v && typeof v === "object");
  const variants: ProductVariant[] = variantsRaw.map((v) => {
    const p = offerPrice(v.offers);
    return { id: str(v.sku ?? v.productID ?? v["@id"]), title: str(v.name), color: str(v.color), size: str(v.size), imageUrl: imageFrom(v.image, base), price: p.price, available: p.available };
  });
  const p = offerPrice(node.offers ?? variantsRaw[0]?.offers);
  const category = str(node.category) ?? str((node.category as Record<string, unknown> | undefined)?.name);
  return {
    source: "json_ld",
    name: str(node.name),
    imageUrl: imageFrom(node.image, base) ?? variants.find((v) => v.imageUrl)?.imageUrl,
    productUrl: toUrl(node.url, base),
    externalProductId: str(node.productGroupID ?? node.sku ?? node.productID),
    color: str(node.color),
    size: str(node.size),
    price: p.price,
    currency: p.currency,
    categoryHint: category,
    variants,
  };
}

/* ------------------------------ Open Graph ------------------------------ */

/** "Store | Linen dress" or "Linen dress – Store" → "Linen dress" (store builders such as Converty add the shop name). */
export function stripSiteName(title: string | undefined, siteName: string | undefined): string | undefined {
  if (!title || !siteName) return title;
  const esc = siteName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sep = "\\s*[|\\-–—:·]\\s*";
  const out = title.replace(new RegExp(`^${esc}${sep}`, "i"), "").replace(new RegExp(`${sep}${esc}$`, "i"), "").trim();
  return out || title;
}

export function fromOpenGraph(doc: Document, base: string): Partial_ | null {
  const type = meta(doc, "og:type");
  const name = stripSiteName(meta(doc, "og:title"), meta(doc, "og:site_name"));
  const image = toHttpsUrl(meta(doc, "og:image:secure_url", "og:image", "twitter:image"), base);
  const price = parsePrice(meta(doc, "product:price:amount", "og:price:amount"));
  if (!name || !image) return null;
  if (!(type && /product/i.test(type)) && price === undefined) return null;
  return {
    source: "open_graph", name, imageUrl: image, productUrl: toUrl(meta(doc, "og:url"), base), price,
    currency: meta(doc, "product:price:currency", "og:price:currency")?.toUpperCase(),
    color: meta(doc, "product:color"), externalProductId: meta(doc, "product:retailer_item_id"),
  };
}

/* ------------------------------ Shopify ------------------------------ */

interface ShopifyThemeVariant { id?: number | string; title?: string; option1?: string | null; option2?: string | null; option3?: string | null; price?: number | string; available?: boolean; featured_image?: { src?: string } | null; featured_media?: { preview_image?: { src?: string } } | null }
interface ShopifyThemeProduct { id?: number | string; title?: string; type?: string; product_type?: string; featured_image?: string; images?: (string | { src?: string })[]; media?: { preview_image?: { src?: string } }[]; options?: (string | { name?: string })[]; variants?: ShopifyThemeVariant[]; price?: number }

function shopifyThemeProduct(doc: Document): ShopifyThemeProduct | null {
  const candidates = doc.querySelectorAll('script[type="application/json"][data-product-json], script[id^="ProductJson"], product-info script[type="application/json"], script[type="application/json"][data-product]');
  for (const s of Array.from(candidates)) {
    try {
      const j = JSON.parse(s.textContent ?? "") as ShopifyThemeProduct & { product?: ShopifyThemeProduct };
      const p = j.product ?? j;
      if (p && (p.title || p.variants)) return p;
    } catch { /* ignore */ }
  }
  return null;
}

export function isShopify(doc: Document, g: Record<string, unknown>): boolean {
  return Boolean(g.Shopify || g.ShopifyAnalytics || doc.querySelector('form[action*="/cart/add"]') && doc.querySelector('link[href*="cdn.shopify.com"], script[src*="cdn.shopify.com"]'));
}

export function fromShopify(doc: Document, base: string, g: Record<string, unknown>): Partial_ | null {
  if (!isShopify(doc, g)) return null;
  const theme = shopifyThemeProduct(doc);
  const analytics = ((g.ShopifyAnalytics as { meta?: { product?: Record<string, unknown> } } | undefined)?.meta?.product
    ?? (g.meta as { product?: Record<string, unknown> } | undefined)?.product) as
    { id?: number; type?: string; variants?: { id?: number; name?: string; public_title?: string; price?: number }[] } | undefined;
  const form = doc.querySelector<HTMLFormElement>('form[action*="/cart/add"]');
  const idInput = form?.querySelector<HTMLInputElement | HTMLSelectElement>('[name="id"]');
  const urlVariant = new URL(base).searchParams.get("variant") ?? undefined;
  const selectedId = str(idInput?.value) ?? urlVariant;

  const optionNames = (theme?.options ?? []).map((o) => (typeof o === "string" ? o : o?.name ?? ""));
  const colorIdx = optionNames.findIndex((n) => COLOR_RE.test(n.trim()));
  const sizeIdx = optionNames.findIndex((n) => SIZE_RE.test(n.trim()));
  const opt = (v: ShopifyThemeVariant, i: number) => (i < 0 ? undefined : str([v.option1, v.option2, v.option3][i]));

  const variants: ProductVariant[] = (theme?.variants ?? []).map((v) => ({
    id: str(v.id), title: str(v.title), color: opt(v, colorIdx), size: opt(v, sizeIdx),
    imageUrl: toHttpsUrl(v.featured_image?.src ?? v.featured_media?.preview_image?.src, base),
    price: parsePrice(v.price, typeof v.price === "number"), available: v.available,
  }));
  if (!variants.length && analytics?.variants) {
    for (const v of analytics.variants) variants.push({ id: str(v.id), title: str(v.public_title ?? v.name), price: parsePrice(v.price, true) });
  }
  const selected = variants.find((v) => v.id === selectedId) ?? (theme?.variants?.length ? variants[0] : undefined);
  const firstImage = theme?.featured_image ?? theme?.images?.[0] ?? theme?.media?.[0]?.preview_image?.src;
  const name = str(theme?.title) ?? text(doc.querySelector(".product__title h1, .product__title, h1.product-single__title, h1.product_title"));
  if (!name && !analytics) return null;
  return {
    source: "shopify",
    name,
    imageUrl: selected?.imageUrl ?? toHttpsUrl(typeof firstImage === "string" ? firstImage : (firstImage as { src?: string } | undefined)?.src, base),
    externalProductId: str(theme?.id ?? analytics?.id),
    externalVariantId: selected?.id,
    color: selected?.color,
    size: selected?.size,
    price: selected?.price ?? parsePrice(theme?.price, true),
    currency: str((g.Shopify as { currency?: { active?: string } } | undefined)?.currency?.active),
    categoryHint: str(theme?.type ?? theme?.product_type ?? analytics?.type),
    variants,
  };
}

/* ------------------------------ WooCommerce ------------------------------ */

interface WooVariation { variation_id?: number; attributes?: Record<string, string>; image?: { src?: string; full_src?: string; url?: string }; display_price?: number; is_in_stock?: boolean }

export function fromWooCommerce(doc: Document, base: string): Partial_ | null {
  const body = doc.body;
  const isWoo = body?.classList.contains("woocommerce") || body?.classList.contains("single-product") || !!doc.querySelector("form.cart, .woocommerce-product-gallery");
  if (!isWoo) return null;
  const name = text(doc.querySelector(".product_title, .product .entry-title"));
  const galleryImg = doc.querySelector<HTMLElement>(".woocommerce-product-gallery__image img, .woocommerce-product-gallery__image a, .wp-post-image");
  const image = toHttpsUrl(galleryImg?.getAttribute("data-large_image") ?? galleryImg?.getAttribute("href") ?? galleryImg?.getAttribute("src"), base);
  const form = doc.querySelector<HTMLFormElement>("form.variations_form");
  let variations: WooVariation[] = [];
  try { variations = JSON.parse(form?.getAttribute("data-product_variations") ?? "[]") as WooVariation[]; } catch { variations = []; }
  if (!Array.isArray(variations)) variations = [];

  // Currently selected attributes, e.g. { attribute_pa_color: "blue", attribute_size: "m" }
  const chosen: Record<string, string> = {};
  doc.querySelectorAll<HTMLSelectElement>('select[name^="attribute_"]').forEach((s) => { if (s.value) chosen[s.name] = s.value; });
  const attrLabel = (key: string, value: string) => {
    const sel = Array.from(doc.querySelectorAll<HTMLSelectElement>("select")).find((x) => x.name === key);
    const opt = sel ? Array.from(sel.options).find((o) => o.value === value) : undefined;
    return text(opt) ?? value;
  };
  const pick = (attrs: Record<string, string>, re: RegExp) => {
    const key = Object.keys(attrs).find((k) => re.test(k.replace(/^attribute_(pa_)?/, "")));
    return key && attrs[key] ? attrLabel(key, attrs[key]!) : undefined;
  };

  const variants: ProductVariant[] = variations.map((v) => ({
    id: str(v.variation_id), color: pick(v.attributes ?? {}, COLOR_RE), size: pick(v.attributes ?? {}, SIZE_RE),
    imageUrl: toHttpsUrl(v.image?.full_src ?? v.image?.url ?? v.image?.src, base), price: parsePrice(v.display_price), available: v.is_in_stock,
  }));
  const variationId = str(doc.querySelector<HTMLInputElement>('input[name="variation_id"]')?.value);
  const selected = variationId && variationId !== "0" ? variants.find((v) => v.id === variationId) : undefined;
  const productId = str(doc.querySelector<HTMLInputElement | HTMLButtonElement>('[name="add-to-cart"]')?.value ?? form?.getAttribute("data-product_id"));
  if (!name && !image) return null;
  const priceEl = doc.querySelector(".summary .price ins .amount, .summary .price .amount, .product .price .amount");
  return {
    source: "woocommerce", name, imageUrl: selected?.imageUrl ?? image, externalProductId: productId, externalVariantId: selected?.id,
    color: pick(chosen, COLOR_RE), size: pick(chosen, SIZE_RE), price: selected?.price ?? parsePrice(text(priceEl)),
    categoryHint: text(doc.querySelector(".posted_in a")), variants,
  };
}

/* ------------------------------ merchant selectors ------------------------------ */

export function fromSelectors(doc: Document, base: string, sel: WidgetSelectors | undefined): Partial_ | null {
  if (!sel) return null;
  const q = (s?: string) => { if (!s) return null; try { return doc.querySelector(s); } catch { return null; } };
  const img = q(sel.productImage);
  const imageRaw = img ? (img.getAttribute("data-zoom-image") ?? img.getAttribute("data-src") ?? img.getAttribute("src") ?? img.getAttribute("href") ?? img.getAttribute("content")) : undefined;
  const valueOf = (el: Element | null) => {
    if (!el) return undefined;
    if (el.tagName === "SELECT") { const o = selectedOption(el as HTMLSelectElement); return text(o) ?? str((el as HTMLSelectElement).value); }
    if (el.tagName === "INPUT") return str((el as HTMLInputElement).value);
    return text(el);
  };
  const out: Partial_ = { source: "selectors", name: text(q(sel.productName)), imageUrl: toHttpsUrl(imageRaw, base), price: parsePrice(text(q(sel.price))), color: valueOf(q(sel.color)), size: valueOf(q(sel.size)) };
  return Object.values(out).filter(Boolean).length > 1 ? out : null;
}

/* ------------------------------ JS API ------------------------------ */

export function fromJsApi(p: Record<string, unknown> | null | undefined, base: string): Partial_ | null {
  if (!p || typeof p !== "object") return null;
  return {
    source: "js_api", name: str(p.name ?? p.title), imageUrl: toHttpsUrl(p.imageUrl ?? p.image, base), productUrl: toUrl(p.url ?? p.productUrl, base),
    externalProductId: str(p.id ?? p.productId), externalVariantId: str(p.variantId), color: str(p.color), size: str(p.size),
    price: parsePrice(p.price), currency: str(p.currency)?.toUpperCase(), categoryHint: str(p.category),
    variants: Array.isArray(p.variants) ? (p.variants as ProductVariant[]).slice(0, 250) : undefined,
  };
}

/* ------------------------------ selected options on the page ------------------------------ */

/** Reads the colour/size the shopper has currently selected using the page's own inputs. */
export function selectedOptions(doc: Document): { color?: string; size?: string } {
  const out: { color?: string; size?: string } = {};
  const label = (el: Element) => {
    const name = el.getAttribute("name") ?? "";
    const m = name.match(/options\[(.+?)\]/) ?? name.match(/^attribute_(?:pa_)?(.+)$/);
    const fieldset = el.closest("fieldset");
    return [m?.[1], name, el.getAttribute("data-option-name"), text(fieldset?.querySelector("legend"))].filter(Boolean) as string[];
  };
  const assign = (names: string[], value: string | undefined) => {
    if (!value) return;
    if (!out.color && names.some((n) => COLOR_RE.test(n.replace(/[:\s]+$/, "").trim()))) out.color = value;
    else if (!out.size && names.some((n) => SIZE_RE.test(n.replace(/[:\s]+$/, "").trim()))) out.size = value;
  };
  doc.querySelectorAll<HTMLInputElement>('input[type="radio"]:checked').forEach((r) => assign(label(r), str(r.value)));
  doc.querySelectorAll<HTMLSelectElement>("select").forEach((s) => {
    const o = selectedOption(s);
    if (o && o.value) assign(label(s), text(o) ?? str(o.value));
  });
  return out;
}

/* ------------------------------ merge ------------------------------ */

const FIELDS = ["name", "imageUrl", "productUrl", "externalProductId", "externalVariantId", "color", "size", "price", "currency", "categoryHint"] as const;

export function mergeDetections(parts: (Partial_ | null)[], pageUrl: string): DetectedProduct | null {
  const list = parts.filter((p): p is Partial_ => !!p);
  const out: Record<string, unknown> = {};
  for (const f of FIELDS) {
    for (const p of list) {
      const v = p[f];
      if (v !== undefined && v !== null && v !== "") { out[f] = v; break; }
    }
  }
  const named = list.find((p) => p.name);
  if (!out.name || !out.imageUrl || !named) return null;
  return {
    ...(out as Omit<DetectedProduct, "source" | "pageUrl" | "variants">),
    source: named.source,
    pageUrl,
    variants: list.find((p) => p.variants && p.variants.length)?.variants ?? [],
  } as DetectedProduct;
}

/** Matches the page path against merchant patterns ("/products/", "/shop/*", "/p/*\/detail"). */
export function matchesProductUrl(pathname: string, patterns: string[]): boolean {
  if (!patterns.length) return true;
  return patterns.some((p) => {
    if (!p.includes("*")) return pathname.includes(p);
    const re = new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}`);
    return re.test(pathname);
  });
}

export function detectProduct(doc: Document, pageUrl: string, opts: DetectOptions = {}): DetectedProduct | null {
  const g = opts.globals ?? {};
  const merged = mergeDetections([
    fromJsApi(opts.jsProduct, pageUrl),
    fromSelectors(doc, pageUrl, opts.selectors),
    fromShopify(doc, pageUrl, g),
    fromWooCommerce(doc, pageUrl),
    fromJsonLd(doc, pageUrl),
    fromOpenGraph(doc, pageUrl),
  ], pageUrl);
  if (!merged) return null;
  // The page's live option inputs reflect what the shopper picked right now.
  const live = selectedOptions(doc);
  if (merged.source !== "js_api" || opts.jsProductIsDefault) {
    merged.color = live.color ?? merged.color;
    merged.size = live.size ?? merged.size;
  }
  // Prefer the image of the variant matching the selected colour (e.g. the red shirt, not the blue one).
  if (merged.color && merged.variants.length) {
    const v = merged.variants.find((x) => x.imageUrl && x.color && x.color.toLowerCase() === merged.color!.toLowerCase());
    if (v?.imageUrl) merged.imageUrl = v.imageUrl;
  }
  return merged;
}

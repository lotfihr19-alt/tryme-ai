/**
 * TRYON AI universal widget.
 *
 *   <script src="https://cdn.tryonai.com/widget.js" data-site-key="pk_live_…" async></script>
 *
 * Framework-independent (plain DOM + shadow DOM), so it runs on Shopify, WooCommerce, custom
 * HTML, React, Next.js, Vue… Nothing on the merchant's page is changed except one inserted
 * button. Cart, checkout and every other part of the store keep working as before.
 *
 * JS API for headless / SPA stores:
 *   window.TryOnAI.setProduct({ name, image, color, size, price, currency, category, id, variantId })
 *   window.TryOnAI.open()      open the modal for the current product
 *   window.TryOnAI.refresh()   re-run detection (e.g. after client-side navigation)
 */
import { inferCategory } from "@tryme/config/categories";
import type { ProductCategory, WidgetConfig } from "@tryme/types";
import { WidgetApi } from "./api";
import { type DetectedProduct, detectProduct, matchesProductUrl } from "./detect";
import { strings } from "./i18n";
import { TryOnModal } from "./modal";
import { css, icons } from "./styles";

declare const __TRYON_API_BASE__: string | undefined;
declare const __TRYON_VERSION__: string;

const LIVE_AR_CATEGORIES: ProductCategory[] = ["t_shirts", "hoodies", "pullovers", "shirts", "jackets", "dresses"];

const DEFAULT_ANCHORS = [
  'form[action*="/cart/add"] button[name="add"]', 'form[action*="/cart/add"] [type="submit"]', ".product-form__buttons",
  "form.cart .single_add_to_cart_button", "form.cart button[type=submit]",
  "[data-add-to-cart]", "button.add-to-cart", "#add-to-cart", 'button[name="add-to-cart"]',
];

interface TryOnGlobal {
  version: string;
  setProduct(p: Record<string, unknown> | null): void;
  /** Like setProduct, but the shopper's live colour/size selection on the page still applies. */
  setProductDefaults(p: Record<string, unknown> | null): void;
  open(): void;
  refresh(): void;
}

type Win = Window & { TryOnAI?: TryOnGlobal | unknown[]; TryOnAIConfig?: { siteKey?: string; apiBase?: string }; __tryonLoaded?: boolean };

function findScript(): HTMLScriptElement | null {
  const cur = document.currentScript as HTMLScriptElement | null;
  if (cur?.dataset.siteKey) return cur;
  return document.querySelector<HTMLScriptElement>("script[data-site-key][src*='widget']") ?? document.querySelector<HTMLScriptElement>("script[data-site-key]");
}

function visitorId(): string {
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
  try {
    let v = localStorage.getItem("tryonai_vid");
    if (!v || !/^[a-z0-9]{8,64}$/.test(v)) { v = make(); localStorage.setItem("tryonai_vid", v); }
    return v;
  } catch {
    return make();
  }
}

export function resolveCategory(p: DetectedProduct, cfg: WidgetConfig): ProductCategory | null {
  return inferCategory(p.categoryHint, p.name) ?? cfg.defaultCategory ?? null;
}

/** Whether the button should show for this product with the merchant's category settings. */
export function isEligible(p: DetectedProduct, cfg: WidgetConfig): boolean {
  const cat = resolveCategory(p, cfg);
  return cat ? cfg.enabledCategories.includes(cat) : true; // unknown category: let the AI auto-detect
}

async function main() {
  const w = window as Win;
  if (w.__tryonLoaded) return;
  w.__tryonLoaded = true;

  const script = findScript();
  const siteKey = script?.dataset.siteKey ?? w.TryOnAIConfig?.siteKey;
  if (!siteKey) return console.warn("[TRYON AI] Missing data-site-key on the widget script.");
  const apiBase = script?.dataset.apiBase ?? w.TryOnAIConfig?.apiBase
    ?? (typeof __TRYON_API_BASE__ === "string" && __TRYON_API_BASE__ ? __TRYON_API_BASE__ : script?.src ? new URL(script.src).origin : location.origin);

  const api = new WidgetApi(apiBase, siteKey, visitorId());
  let config: WidgetConfig;
  try {
    config = (await api.config()).config;
  } catch (e) {
    return console.warn("[TRYON AI] Widget disabled:", (e as Error).message);
  }
  const t = strings(config.locale, navigator.language);

  // Product the merchant passed through the JS API (queued calls before load are supported).
  let jsProduct: Record<string, unknown> | null = null;
  let jsProductIsDefault = false;
  const queued = Array.isArray(w.TryOnAI) ? (w.TryOnAI as unknown[]) : [];

  let buttonHost: HTMLElement | null = null;
  let modalOpen = false;
  let shownFor = "";
  let tracked = false;

  const detect = () => detectProduct(document, location.href, { selectors: config.selectors, jsProduct, jsProductIsDefault, globals: w as unknown as Record<string, unknown> });

  const open = () => {
    if (modalOpen) return;
    const product = detect(); // read the CURRENT selection (colour/size) at click time
    if (!product) return;
    const category = resolveCategory(product, config);
    if (category) product.category = category;
    modalOpen = true;
    api.track("modal_opened", { productName: product.name });
    const liveArAvailable = config.modes.liveAr && !!navigator.mediaDevices?.getUserMedia && (!category || LIVE_AR_CATEGORIES.includes(category));
    new TryOnModal({
      api, config, t, product, liveArAvailable,
      onClose: (reason) => { modalOpen = false; if (reason === "close") api.track("modal_closed", { productName: product.name }); },
    }).open();
  };

  const placeButton = () => {
    const productPage = matchesProductUrl(location.pathname, config.productUrlPatterns);
    const product = productPage ? detect() : null;
    if (!tracked) {
      tracked = true;
      api.track("widget_loaded");
      api.track(product ? "product_detected" : "product_not_detected", { productName: product?.name, properties: product ? { source: product.source } : {} });
    }
    if (!product || !isEligible(product, config)) { buttonHost?.remove(); buttonHost = null; shownFor = ""; return; }
    if (buttonHost?.isConnected && shownFor === location.pathname) return;

    buttonHost?.remove();
    buttonHost = document.createElement("div");
    buttonHost.setAttribute("data-tryon-ai", "button");
    const shadow = buttonHost.attachShadow({ mode: "open" });
    const b = config.button;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `btn${b.placement === "floating" ? " floating" : ""}`;
    btn.style.cssText = `background:${b.background};color:${b.color};border-radius:${b.radius}px;${b.fullWidth && b.placement !== "floating" ? "width:100%;" : ""}`;
    btn.innerHTML = icons.sparkle;
    btn.append(document.createTextNode(b.label));
    btn.addEventListener("click", () => { api.track("button_clicked", { productName: product.name }); open(); });
    const style = document.createElement("style");
    style.textContent = css(config.accentColor);
    shadow.append(style, btn);

    let anchor: Element | null = null;
    if (b.placement !== "floating") {
      for (const sel of [config.selectors.buttonAnchor, ...DEFAULT_ANCHORS]) {
        if (!sel) continue;
        try { anchor = document.querySelector(sel); } catch { anchor = null; }
        if (anchor) break;
      }
    }
    if (anchor) {
      buttonHost.style.cssText = `display:${b.fullWidth ? "block" : "inline-block"};margin:10px 0`;
      anchor.insertAdjacentElement(b.placement === "before_add_to_cart" ? "beforebegin" : "afterend", buttonHost);
    } else {
      btn.classList.add("floating");
      document.body.append(buttonHost);
    }
    shownFor = location.pathname;
    api.track("button_shown", { productName: product.name });
  };

  // Re-run on client-side navigation and DOM changes (SPA themes, React/Next.js storefronts).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(placeButton, 300); };
  for (const m of ["pushState", "replaceState"] as const) {
    const orig = history[m];
    history[m] = function (this: History, ...args: Parameters<History["pushState"]>) { const r = orig.apply(this, args); schedule(); return r; } as History["pushState"];
  }
  addEventListener("popstate", schedule);
  new MutationObserver(() => { if (!buttonHost?.isConnected || shownFor !== location.pathname) schedule(); })
    .observe(document.body, { childList: true, subtree: true });

  const g: TryOnGlobal = {
    version: __TRYON_VERSION__,
    setProduct(p) { jsProduct = p && typeof p === "object" ? p : null; jsProductIsDefault = false; shownFor = ""; schedule(); },
    setProductDefaults(p) { jsProduct = p && typeof p === "object" ? p : null; jsProductIsDefault = true; shownFor = ""; schedule(); },
    open,
    refresh() { shownFor = ""; placeButton(); },
  };
  w.TryOnAI = g;
  for (const call of queued) {
    const [name, arg] = Array.isArray(call) ? (call as [unknown, unknown]) : [];
    if (name === "setProduct" || name === "setProductDefaults") g[name](arg as Record<string, unknown>);
  }
  placeButton();

  // ?tryon_debug=1 prints what was detected, to check an installation on any product page.
  if (new URLSearchParams(location.search).get("tryon_debug") === "1") {
    const p = detect();
    console.info("[TRYON AI] widget", __TRYON_VERSION__, "site key", siteKey, "API", apiBase);
    console.info("[TRYON AI] product page:", matchesProductUrl(location.pathname, config.productUrlPatterns), "detected:", p);
    if (p) console.info("[TRYON AI] category:", resolveCategory(p, config), "eligible:", isEligible(p, config));
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => void main());
  else void main();
}

import type { WidgetConfig } from "@tryme/types";
import { type JobStatus, type Session, type WidgetApi, WidgetApiError } from "./api";
import type { DetectedProduct } from "./detect";
import type { Strings } from "./i18n";
import { frameToBlob, preparePhoto } from "./image";
import { css, icons } from "./styles";

/** Tiny DOM builder. Text always goes through textContent: product data from the page is never parsed as HTML. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string | boolean | undefined> = {}, ...children: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === "html") el.innerHTML = String(v); // only used with our own static icon SVGs
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children) if (c != null) el.append(c);
  return el;
}

/** The focused element, looking inside open shadow roots (our button lives in one). */
function deepActiveElement(): HTMLElement | null {
  let a = document.activeElement as HTMLElement | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement as HTMLElement;
  return a;
}

export interface ModalOptions {
  api: WidgetApi;
  config: WidgetConfig;
  t: Strings;
  product: DetectedProduct;
  liveArAvailable: boolean;
  onClose(reason: "close" | "return"): void;
}

/** The try-on modal, opened over the merchant's product page. The shopper never leaves the site. */
export class TryOnModal {
  private host = h("div", { "data-tryon-ai": "modal" });
  private root = this.host.attachShadow({ mode: "open" });
  private body!: HTMLElement;
  private session: Session | null = null;
  private stream: MediaStream | null = null;
  private lastPhotoUrl: string | null = null;
  private previouslyFocused = deepActiveElement();
  private consent = false;
  private aborted = false;
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") this.close("close");
    if (e.key === "Tab") this.trapFocus(e);
  };

  constructor(private readonly o: ModalOptions) {}

  open() {
    const { t, config, product } = this.o;
    const dark = config.theme === "dark" || (config.theme === "auto" && matchMedia?.("(prefers-color-scheme: dark)").matches);
    const closeBtn = h("button", { class: "close", type: "button", "aria-label": t.close, html: icons.close });
    closeBtn.addEventListener("click", () => this.close("close"));
    const details = [product.color && `${t.color}: ${product.color}`, product.size && `${t.size}: ${product.size}`].filter(Boolean).join(" · ");
    this.body = h("div", { class: "body" });
    const dialog = h("div", { class: `dialog${dark ? " dark" : ""}`, role: "dialog", "aria-modal": "true", "aria-labelledby": "tryon-title" },
      h("header", {}, h("h2", { id: "tryon-title" }, t.title), closeBtn),
      h("div", { class: "product" }, h("img", { src: product.imageUrl, alt: "" }), h("div", {}, h("b", {}, product.name), details ? h("span", {}, details) : null)),
      this.body,
      config.showBranding ? h("footer", {}, t.powered) : null,
    );
    const overlay = h("div", { class: "overlay" }, dialog);
    overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) this.close("close"); });
    this.root.append(h("style", {}, css(config.accentColor)), overlay);
    document.body.append(this.host);
    document.addEventListener("keydown", this.onKey, true);
    this.chooseStep();
    closeBtn.focus();
  }

  close(reason: "close" | "return") {
    this.aborted = true;
    this.stopCamera();
    document.removeEventListener("keydown", this.onKey, true);
    if (this.lastPhotoUrl) URL.revokeObjectURL(this.lastPhotoUrl);
    this.host.remove();
    this.previouslyFocused?.focus?.();
    this.o.onClose(reason);
  }

  private trapFocus(e: KeyboardEvent) {
    const f = Array.from(this.root.querySelectorAll<HTMLElement>("button, input, a[href], [tabindex]:not([tabindex='-1'])")).filter((x) => !x.hasAttribute("disabled"));
    if (!f.length) return;
    const first = f[0]!, last = f[f.length - 1]!;
    const active = this.root.activeElement;
    if (e.shiftKey && active === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && active === last) { first.focus(); e.preventDefault(); }
  }

  private set(...nodes: Node[]) {
    this.body.replaceChildren(...nodes);
  }

  private errorBox(msg: string) {
    return h("p", { class: "err", role: "alert" }, msg);
  }

  /* -------- step 1: choose photo or camera -------- */
  private chooseStep(error?: string) {
    const { t, config } = this.o;
    const card = (icon: string, title: string, body: string, onClick: () => void) => {
      const b = h("button", { class: "card", type: "button" }, h("span", { class: "ic", html: icon }), h("span", {}, h("b", {}, title), h("span", {}, body)));
      b.addEventListener("click", onClick);
      return b;
    };
    const err = h("div", { "aria-live": "polite" }, error ? this.errorBox(error) : null);
    const box = h("input", { type: "checkbox", id: "consent" }) as HTMLInputElement;
    box.checked = this.consent;
    box.addEventListener("change", () => { this.consent = box.checked; if (box.checked) err.replaceChildren(); });
    const needConsent = () => { if (this.consent) return true; err.replaceChildren(this.errorBox(t.consentRequired)); box.focus(); return false; };

    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/heic", class: "sr", "aria-hidden": "true", tabindex: "-1" }) as HTMLInputElement;
    file.addEventListener("change", () => { const f = file.files?.[0]; if (f) void this.runPhoto(f); });

    const cards = h("div", { class: "cards" });
    if (config.modes.photo) cards.append(card(icons.upload, t.photoTitle, t.photoBody, () => { if (needConsent()) file.click(); }));
    if (this.o.liveArAvailable) cards.append(card(icons.camera, t.cameraTitle, t.cameraBody, () => { if (needConsent()) void this.cameraStep(); }));

    this.set(
      h("p", { class: "lead" }, t.choose), cards, file,
      h("label", { class: "consent", for: "consent" }, box, h("span", {}, t.consent)),
      err,
    );
  }

  /* -------- step 2a: photo upload → AI result -------- */
  private async runPhoto(input: Blob) {
    const { t, api, product } = this.o;
    if (input.size > 15 * 1024 * 1024) return this.chooseStep(t.tooLarge);
    this.o.api.track("photo_selected", { productName: product.name });
    this.processingStep();
    try {
      const photo = await preparePhoto(input);
      if (this.lastPhotoUrl) URL.revokeObjectURL(this.lastPhotoUrl);
      this.lastPhotoUrl = URL.createObjectURL(photo);
      this.session ??= await api.openSession(product, "photo");
      api.track("tryon_started", { sessionId: this.session.sessionId, productName: product.name });
      let job = await api.startTryOn(this.session, photo, this.consent);
      const started = Date.now();
      while ((job.status === "queued" || job.status === "processing") && Date.now() - started < 120_000) {
        await new Promise((r) => setTimeout(r, 2000));
        if (this.aborted) return;
        job = await api.job(this.session, job.jobId);
      }
      if (this.aborted) return;
      if (job.status === "succeeded" && job.resultUrl) {
        api.track("tryon_succeeded", { sessionId: this.session.sessionId, productName: product.name });
        this.resultStep(job);
      } else {
        api.track("tryon_failed", { sessionId: this.session.sessionId, productName: product.name, properties: { status: job.status } });
        this.chooseStep(job.message ?? t.error);
      }
    } catch (e) {
      if (this.aborted) return;
      api.track("tryon_failed", { sessionId: this.session?.sessionId, productName: product.name, properties: { code: e instanceof WidgetApiError ? e.code : "network" } });
      this.chooseStep(e instanceof WidgetApiError ? e.message : t.error);
    }
  }

  private processingStep() {
    const { t } = this.o;
    this.set(h("div", { class: "center", role: "status", "aria-live": "polite" }, h("div", { class: "spinner" }), h("p", { class: "lead" }, t.processing), h("p", { class: "muted" }, t.processingHint)));
  }

  private resultStep(job: JobStatus) {
    const { t, api, product } = this.o;
    const compare = h("div", { class: "compare", style: "--pos:50%" },
      h("img", { src: job.resultUrl!, alt: `${t.resultAlt} ${product.name}` }),
      this.lastPhotoUrl ? h("img", { class: "before", src: this.lastPhotoUrl, alt: "" }) : null,
      h("span", { class: "tag l" }, t.before), h("span", { class: "tag r" }, t.after),
      h("div", { class: "handle" }, h("div", { class: "knob", html: icons.arrows })),
    );
    const range = h("input", { type: "range", min: "0", max: "100", value: "50", "aria-label": `${t.before} / ${t.after}` }) as HTMLInputElement;
    range.addEventListener("input", () => compare.style.setProperty("--pos", `${range.value}%`));
    compare.append(range);

    const download = h("button", { class: "btn secondary", type: "button" }, t.download);
    download.addEventListener("click", async () => {
      api.track("result_downloaded", { sessionId: this.session?.sessionId, productName: product.name });
      try {
        const blob = await (await fetch(job.resultUrl!)).blob();
        const a = h("a", { href: URL.createObjectURL(blob), download: "try-on.jpg" });
        document.body.append(a); a.click(); a.remove();
      } catch { window.open(job.resultUrl!, "_blank", "noopener"); }
    });
    const another = h("button", { class: "btn secondary", type: "button" }, t.another);
    another.addEventListener("click", () => this.chooseStep());
    const back = h("button", { class: "btn primary", type: "button" }, t.back);
    back.addEventListener("click", () => { api.track("return_to_product", { sessionId: this.session?.sessionId, productName: product.name }); this.close("return"); });
    this.set(compare, h("div", { class: "row" }, download, another), h("div", { class: "row" }, back));
    back.focus();
  }

  /* -------- step 2b: live camera preview (on-device, no credits) -------- */
  private async cameraStep() {
    const { t, api, product } = this.o;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1706 } }, audio: false });
    } catch {
      return this.chooseStep(t.cameraDenied);
    }
    if (this.aborted) return this.stopCamera();
    api.track("live_ar_started", { productName: product.name });
    this.session ??= await api.openSession(product, "live_ar").catch(() => null);
    const video = h("video", { autoplay: true, playsinline: true, muted: true }) as HTMLVideoElement;
    video.srcObject = this.stream;
    const garment = h("img", { class: "garment", src: product.imageUrl, alt: "", crossorigin: "anonymous", draggable: "false" });
    const cam = h("div", { class: "cam" }, video, garment, h("div", { class: "label" }, t.cameraLabel));
    let x = 50, y = 42, w = 55;
    const place = () => { garment.style.left = `${x}%`; garment.style.top = `${y}%`; garment.style.width = `${w}%`; };
    garment.addEventListener("pointerdown", (e) => {
      garment.setPointerCapture(e.pointerId);
      const rect = cam.getBoundingClientRect();
      const move = (ev: PointerEvent) => { x = Math.min(95, Math.max(5, ((ev.clientX - rect.left) / rect.width) * 100)); y = Math.min(95, Math.max(5, ((ev.clientY - rect.top) / rect.height) * 100)); place(); };
      const up = () => { garment.removeEventListener("pointermove", move); garment.removeEventListener("pointerup", up); };
      garment.addEventListener("pointermove", move); garment.addEventListener("pointerup", up);
    });
    const scale = h("input", { type: "range", class: "scale", min: "20", max: "100", value: String(w), "aria-label": "Size" }) as HTMLInputElement;
    scale.addEventListener("input", () => { w = Number(scale.value); place(); });
    const capture = h("button", { class: "btn primary", type: "button", html: `${icons.sparkle}<span></span>` });
    capture.querySelector("span")!.textContent = t.capture;
    capture.addEventListener("click", async () => {
      const blob = await frameToBlob(video, true);
      this.stopCamera();
      if (blob) void this.runPhoto(blob);
    });
    const back = h("button", { class: "btn secondary", type: "button" }, t.photoTitle);
    back.addEventListener("click", () => { this.stopCamera(); this.chooseStep(); });
    this.set(cam, scale, h("div", { class: "row" }, capture), h("div", { class: "row" }, back));
  }

  private stopCamera() {
    this.stream?.getTracks().forEach((tr) => tr.stop());
    this.stream = null;
  }
}

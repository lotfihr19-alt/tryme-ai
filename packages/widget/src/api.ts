import type { AnalyticsEvent, TryOnMode, WidgetConfig } from "@tryme/types";
import type { DetectedProduct } from "./detect";

export interface Session { sessionId: string; token: string }
export interface JobStatus { jobId: string; status: "queued" | "processing" | "succeeded" | "failed" | "canceled"; resultUrl?: string; message?: string }

export class WidgetApiError extends Error {
  constructor(public readonly code: string, message: string, public readonly status: number) { super(message); }
}

/** Thin client for /api/widget/v1. No cookies are ever sent (credentials: "omit"). */
export class WidgetApi {
  private readonly base: string;
  constructor(apiBase: string, private readonly siteKey: string, private readonly visitorId: string) {
    this.base = `${apiBase.replace(/\/$/, "")}/api/widget/v1`;
  }

  private async req<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${this.base}${path}`, { ...init, credentials: "omit", mode: "cors" });
    const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } } & T;
    if (!res.ok) throw new WidgetApiError(body.error?.code ?? `http_${res.status}`, body.error?.message ?? "Request failed", res.status);
    return body;
  }

  config(): Promise<{ config: WidgetConfig }> {
    return this.req(`/config?key=${encodeURIComponent(this.siteKey)}`);
  }

  openSession(product: DetectedProduct, mode: TryOnMode): Promise<Session> {
    return this.req(`/sessions?key=${encodeURIComponent(this.siteKey)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product, mode, visitorId: this.visitorId }),
    });
  }

  startTryOn(s: Session, photo: Blob, consent: boolean): Promise<JobStatus> {
    const form = new FormData();
    form.set("photo", photo, "photo.jpg");
    form.set("consent", consent ? "true" : "false");
    return this.req(`/tryons`, { method: "POST", headers: { Authorization: `Bearer ${s.token}` }, body: form });
  }

  job(s: Session, jobId: string): Promise<JobStatus> {
    return this.req(`/tryons/${encodeURIComponent(jobId)}`, { headers: { Authorization: `Bearer ${s.token}` } });
  }

  /** Fire-and-forget analytics. text/plain keeps it a "simple" CORS request (no preflight). */
  track(event: AnalyticsEvent, extra: { sessionId?: string; productName?: string; properties?: Record<string, unknown> } = {}) {
    const payload = JSON.stringify({ key: this.siteKey, event, visitorId: this.visitorId, pagePath: location.pathname, ...extra });
    const url = `${this.base}/events`;
    try {
      if (navigator.sendBeacon?.(url, new Blob([payload], { type: "text/plain" }))) return;
    } catch { /* fall through */ }
    fetch(url, { method: "POST", body: payload, headers: { "Content-Type": "text/plain" }, credentials: "omit", keepalive: true }).catch(() => {});
  }
}

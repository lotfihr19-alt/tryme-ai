import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type AllowedDomain, type IntegrationSettingsRow, SITE_KEY_RE, buildWidgetConfig, checkOrigin, verifyDomain } from "@tryme/integrations";
import type { Platform, SubscriptionStatus, WidgetConfig } from "@tryme/types";

export interface LoadedIntegration {
  id: string;
  merchantId: string;
  platform: Platform;
  status: "pending" | "active" | "paused" | "disabled";
  siteKey: string;
  lastSeenAt: string | null;
  merchantSuspended: boolean;
  retentionHours: number;
  subscription: SubscriptionStatus | null;
  plan: { liveAr: boolean; removeBranding: boolean; api: boolean };
  domains: (AllowedDomain & { id: string; token: string; lastCheckAt: string | null })[];
  settings: IntegrationSettingsRow & { daily_tryon_limit: number };
}

const SELECT = `id, merchant_id, platform, status, public_site_key, last_seen_at,
  merchant_accounts!inner(is_suspended, photo_retention_hours, subscriptions(status, plans(features))),
  integration_domains(id, hostname, include_subdomains, verified_at, verification_token, last_check_at),
  integration_settings(*)`;

type Row = {
  id: string; merchant_id: string; platform: Platform; status: LoadedIntegration["status"]; public_site_key: string; last_seen_at: string | null;
  merchant_accounts: { is_suspended: boolean; photo_retention_hours: number; subscriptions: { status: SubscriptionStatus; plans: { features: Record<string, boolean> } | null }[] };
  integration_domains: { id: string; hostname: string; include_subdomains: boolean; verified_at: string | null; verification_token: string; last_check_at: string | null }[];
  integration_settings: (IntegrationSettingsRow & { daily_tryon_limit: number }) | (IntegrationSettingsRow & { daily_tryon_limit: number })[] | null;
};

function toLoaded(r: Row): LoadedIntegration | null {
  const settings = Array.isArray(r.integration_settings) ? r.integration_settings[0] : r.integration_settings;
  if (!settings) return null;
  const sub = r.merchant_accounts.subscriptions.find((s) => s.status !== "canceled") ?? null;
  const f = sub?.plans?.features ?? {};
  return {
    id: r.id, merchantId: r.merchant_id, platform: r.platform, status: r.status, siteKey: r.public_site_key, lastSeenAt: r.last_seen_at,
    merchantSuspended: r.merchant_accounts.is_suspended, retentionHours: r.merchant_accounts.photo_retention_hours,
    subscription: sub?.status ?? null,
    plan: { liveAr: Boolean(f.live_ar), removeBranding: Boolean(f.remove_branding), api: Boolean(f.api) },
    domains: r.integration_domains.map((d) => ({ id: d.id, hostname: d.hostname, includeSubdomains: d.include_subdomains, verified: !!d.verified_at, token: d.verification_token, lastCheckAt: d.last_check_at })),
    settings,
  };
}

export async function loadIntegrationByKey(db: SupabaseClient, siteKey: string | null): Promise<LoadedIntegration | null> {
  if (!siteKey || !SITE_KEY_RE.test(siteKey)) return null;
  const { data } = await db.from("website_integrations").select(SELECT).eq("public_site_key", siteKey).maybeSingle();
  return data ? toLoaded(data as unknown as Row) : null;
}

export async function loadIntegrationById(db: SupabaseClient, id: string): Promise<LoadedIntegration | null> {
  const { data } = await db.from("website_integrations").select(SELECT).eq("id", id).maybeSingle();
  return data ? toLoaded(data as unknown as Row) : null;
}

export type Gate = { ok: true; hostname: string } | { ok: false; code: string; message: string; status: number };

/** Every widget request goes through this: key valid, integration live, origin registered (and verified for try-ons). */
export function gate(integration: LoadedIntegration | null, origin: string | null, opts: { requireVerified: boolean }): Gate {
  if (!integration) return { ok: false, code: "invalid_site_key", message: "Unknown site key.", status: 401 };
  if (integration.merchantSuspended || integration.status === "disabled") return { ok: false, code: "integration_disabled", message: "Try-on is disabled for this website.", status: 403 };
  if (integration.status === "paused") return { ok: false, code: "integration_paused", message: "Try-on is paused for this website.", status: 403 };
  const o = checkOrigin(origin, integration.domains, { allowUnverified: !opts.requireVerified });
  if (!o.ok) {
    const message = o.reason === "domain_not_verified"
      ? "This website's domain is not verified yet. Verify it in the TRYON AI dashboard."
      : o.reason === "domain_not_registered" ? "This website is not registered for this site key." : "Missing or invalid Origin.";
    return { ok: false, code: o.reason, message, status: 403 };
  }
  return { ok: true, hostname: o.hostname };
}

export function widgetConfig(i: LoadedIntegration): WidgetConfig {
  return buildWidgetConfig({ id: i.id, platform: i.platform }, i.settings, i.plan);
}

/** Records that the snippet is installed (throttled to one write per 5 minutes). */
export async function markSeen(db: SupabaseClient, i: LoadedIntegration) {
  if (i.lastSeenAt && Date.now() - new Date(i.lastSeenAt).getTime() < 5 * 60_000) return;
  const now = new Date().toISOString();
  await db.from("website_integrations").update({ last_seen_at: now, ...(i.lastSeenAt ? {} : { installed_at: now }) }).eq("id", i.id);
}

/**
 * Checks ownership of one domain and stores the outcome. The first verified domain moves a
 * pending integration to active. Throttled by the caller via `lastCheckAt`.
 */
export async function runVerification(db: SupabaseClient, i: LoadedIntegration, domainId: string) {
  const d = i.domains.find((x) => x.id === domainId);
  if (!d || d.verified) return { verified: d?.verified ?? false, error: d ? undefined : "Domain not found" };
  const r = await verifyDomain(d.hostname, { siteKey: i.siteKey, token: d.token });
  const now = new Date().toISOString();
  if (r.verified) {
    const { error } = await db.from("integration_domains").update({ verified_at: now, verification_method: r.method, last_check_at: now, last_check_error: null }).eq("id", d.id);
    if (error) {
      const taken = error.code === "23505";
      await db.from("integration_domains").update({ last_check_at: now, last_check_error: taken ? "This domain is already verified by another TRYON AI account." : error.message }).eq("id", d.id);
      return { verified: false, error: taken ? "This domain is already verified by another TRYON AI account. Contact support if it's yours." : error.message };
    }
    if (i.status === "pending") await db.from("website_integrations").update({ status: "active" }).eq("id", i.id);
    await db.from("audit_logs").insert({ merchant_id: i.merchantId, action: "domain.verified", target_table: "integration_domains", target_id: d.id, details: { hostname: d.hostname, method: r.method } });
    return { verified: true, method: r.method };
  }
  await db.from("integration_domains").update({ last_check_at: now, last_check_error: r.error }).eq("id", d.id);
  return { verified: false, error: r.error };
}

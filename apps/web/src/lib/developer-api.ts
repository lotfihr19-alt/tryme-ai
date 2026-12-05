import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SECRET_KEY_RE, secretMatches } from "@tryme/integrations";
import { NextResponse } from "next/server";
import { bearer } from "./widget/http";
import { type LoadedIntegration, loadIntegrationById } from "./widget/integration";

export const apiJson = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const apiFail = (code: string, message: string, status: number) => apiJson({ error: { code, message } }, status);

export type ApiAuth = { ok: true; integration: LoadedIntegration; keyId: string } | { ok: false; res: NextResponse };

/**
 * Developer API authentication: `Authorization: Bearer sk_live_…` (server-side secret key).
 * Keys are looked up by prefix and compared by SHA-256 hash in constant time.
 */
export async function authorizeApiKey(req: Request, db: SupabaseClient, scope: string): Promise<ApiAuth> {
  const key = bearer(req);
  if (!key || !SECRET_KEY_RE.test(key)) return { ok: false, res: apiFail("unauthorized", "Missing or invalid API key.", 401) };
  const { data } = await db.from("integration_api_keys").select("id, integration_id, key_hash, scopes, revoked_at").eq("key_prefix", key.slice(0, 16)).maybeSingle();
  if (!data || data.revoked_at || !secretMatches(key, data.key_hash)) return { ok: false, res: apiFail("unauthorized", "Missing or invalid API key.", 401) };
  if (!(data.scopes as string[]).includes(scope)) return { ok: false, res: apiFail("forbidden", `This key lacks the ${scope} scope.`, 403) };
  const integration = await loadIntegrationById(db, data.integration_id);
  if (!integration || integration.merchantSuspended || integration.status === "disabled" || integration.status === "paused") {
    return { ok: false, res: apiFail("integration_disabled", "This integration is not active.", 403) };
  }
  if (!integration.plan.api) return { ok: false, res: apiFail("plan_required", "The developer API is included in the Pro and Business plans.", 402) };
  await db.from("integration_api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  await db.from("usage_logs").insert({ merchant_id: integration.merchantId, integration_id: integration.id, kind: "api_request" });
  return { ok: true, integration, keyId: data.id };
}

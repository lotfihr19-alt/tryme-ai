import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type SessionClaims, originHostname, verifySessionToken } from "@tryme/integrations";
import { bearer } from "./http";
import { type LoadedIntegration, gate, loadIntegrationById } from "./integration";
import { sessionSecret } from "./secret";

export type SessionAuth =
  | { ok: true; claims: SessionClaims; integration: LoadedIntegration }
  | { ok: false; code: string; message: string; status: number };

/** Validates the widget session token, that it is used from the origin it was issued to, and that the site is still allowed. */
export async function authorizeSession(req: Request, db: SupabaseClient): Promise<SessionAuth> {
  const secret = sessionSecret();
  if (!secret) return { ok: false, code: "not_configured", message: "Try-on is not configured on the server.", status: 503 };
  const claims = verifySessionToken(bearer(req), secret);
  if (!claims) return { ok: false, code: "invalid_session", message: "Your try-on session expired. Please start again.", status: 401 };
  if (originHostname(req.headers.get("origin")) !== claims.org) return { ok: false, code: "origin_mismatch", message: "Session used from another site.", status: 403 };
  const integration = await loadIntegrationById(db, claims.iid);
  const g = gate(integration, req.headers.get("origin"), { requireVerified: true });
  if (!g.ok) return g;
  return { ok: true, claims, integration: integration! };
}

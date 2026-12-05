import { WIDGET_LIMITS } from "@tryme/integrations";
import { after } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { apiError, clientIp, json, preflight } from "@/lib/widget/http";
import { gate, loadIntegrationByKey, markSeen, runVerification, widgetConfig } from "@/lib/widget/integration";
import { limited } from "@/lib/widget/limits";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

/**
 * GET /api/widget/v1/config?key=pk_live_…
 * Called by widget.js on every product page load. Returns the merchant's widget settings when
 * the request comes from a registered, verified domain. The first load from a registered but
 * unverified domain triggers ownership verification automatically (the installed snippet
 * itself is the proof), so installing the snippet is the only step.
 */
export async function GET(req: Request) {
  if (await limited("config", clientIp(req), WIDGET_LIMITS.configPerIp)) return apiError(req, "rate_limited", "Too many requests.", 429);
  const key = new URL(req.url).searchParams.get("key");
  const db = createSupabaseAdminClient();
  const integration = await loadIntegrationByKey(db, key);
  const origin = req.headers.get("origin");

  const loose = gate(integration, origin, { requireVerified: false });
  if (!loose.ok) return apiError(req, loose.code, loose.message, loose.status);
  const i = integration!;
  after(() => markSeen(db, i));

  const strict = gate(i, origin, { requireVerified: true });
  if (!strict.ok) {
    const d = i.domains.find((x) => !x.verified && (x.hostname === loose.hostname || loose.hostname.endsWith(`.${x.hostname}`)));
    if (d && (!d.lastCheckAt || Date.now() - new Date(d.lastCheckAt).getTime() > 10 * 60_000)) {
      after(() => runVerification(db, i, d.id).then(() => undefined));
    }
    return apiError(req, strict.code, strict.message, strict.status);
  }
  return json(req, { config: widgetConfig(i) }, 200, { "Cache-Control": "public, max-age=60" });
}

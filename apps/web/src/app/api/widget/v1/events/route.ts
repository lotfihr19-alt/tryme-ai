import { WIDGET_LIMITS } from "@tryme/integrations";
import { ANALYTICS_EVENTS } from "@tryme/types";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { clientIp, corsHeaders, preflight } from "@/lib/widget/http";
import { gate, loadIntegrationByKey } from "@/lib/widget/integration";
import { limited } from "@/lib/widget/limits";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const Body = z.object({
  key: z.string(),
  event: z.enum(ANALYTICS_EVENTS),
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
  sessionId: z.string().uuid().optional(),
  pagePath: z.string().max(500).optional(),
  productName: z.string().max(200).optional(),
  properties: z.record(z.string(), z.union([z.string().max(200), z.number(), z.boolean()])).optional(),
});

/** POST /api/widget/v1/events: analytics beacon (text/plain JSON, no preflight). Always answers 204. */
export async function POST(req: Request) {
  const done = () => new NextResponse(null, { status: 204, headers: corsHeaders(req.headers.get("origin")) });
  if (await limited("events", clientIp(req), WIDGET_LIMITS.eventsPerIp)) return done();
  const parsed = Body.safeParse(JSON.parse((await req.text().catch(() => "")) || "null"));
  if (!parsed.success) return done();
  const e = parsed.data;
  const db = createSupabaseAdminClient();
  const i = await loadIntegrationByKey(db, e.key);
  if (!gate(i, req.headers.get("origin"), { requireVerified: true }).ok) return done();
  let sessionId: string | null = null;
  if (e.sessionId) {
    const { data } = await db.from("tryon_sessions").select("id").eq("id", e.sessionId).eq("integration_id", i!.id).maybeSingle();
    sessionId = data?.id ?? null;
  }
  await db.from("analytics_events").insert({
    merchant_id: i!.merchantId, integration_id: i!.id, tryon_session_id: sessionId, event: e.event, visitor_id: e.visitorId ?? null,
    page_path: e.pagePath ?? null, product_name: e.productName ?? null, properties: e.properties ?? {},
  });
  if (e.event === "return_to_product" || e.event === "modal_closed") {
    if (sessionId) await db.from("tryon_sessions").update({ status: "completed", ended_at: new Date().toISOString() }).eq("id", sessionId);
  }
  return done();
}

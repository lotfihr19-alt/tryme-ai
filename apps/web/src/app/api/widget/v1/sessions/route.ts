import { inferCategory } from "@tryme/config";
import { WIDGET_LIMITS, signSessionToken } from "@tryme/integrations";
import { ProductContextSchema, TRYON_MODES } from "@tryme/types";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { apiError, clientIp, json, preflight } from "@/lib/widget/http";
import { gate, loadIntegrationByKey } from "@/lib/widget/integration";
import { limited } from "@/lib/widget/limits";
import { sessionSecret } from "@/lib/widget/secret";

export const dynamic = "force-dynamic";
export const OPTIONS = preflight;

const Body = z.object({
  product: ProductContextSchema,
  mode: z.enum(TRYON_MODES).default("photo"),
  visitorId: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/).optional(),
});

/**
 * POST /api/widget/v1/sessions?key=pk_live_…
 * Opens a try-on session for the product currently displayed on the merchant's page.
 * Stores the detected product as a TEMPORARY context (expires after 24h); no catalogue entry is created.
 */
export async function POST(req: Request) {
  if (await limited("sessions", clientIp(req), WIDGET_LIMITS.sessionsPerIp)) return apiError(req, "rate_limited", "Too many requests.", 429);
  const secret = sessionSecret();
  if (!secret) return apiError(req, "not_configured", "Try-on is not configured on the server.", 503);
  const db = createSupabaseAdminClient();
  const integration = await loadIntegrationByKey(db, new URL(req.url).searchParams.get("key"));
  const g = gate(integration, req.headers.get("origin"), { requireVerified: true });
  if (!g.ok) return apiError(req, g.code, g.message, g.status);
  const i = integration!;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(req, "invalid_product", "The product on this page couldn't be read.", 422);
  const { product, mode, visitorId } = parsed.data;
  if (mode === "live_ar" && !(i.settings.live_ar_enabled && i.plan.liveAr)) return apiError(req, "mode_disabled", "Live camera is not enabled.", 403);
  if (mode === "photo" && !i.settings.photo_enabled) return apiError(req, "mode_disabled", "Photo try-on is not enabled.", 403);
  // The page URL must be on the same site the request comes from.
  const pageHost = new URL(product.pageUrl).hostname.toLowerCase();
  if (pageHost !== g.hostname) return apiError(req, "origin_mismatch", "Product page and origin don't match.", 403);

  const category = product.category ?? inferCategory(product.categoryHint, product.name) ?? i.settings.default_category ?? null;
  const { data: ctx, error: e1 } = await db.from("product_context_sessions").insert({
    integration_id: i.id, merchant_id: i.merchantId, source: product.source, page_url: product.pageUrl, product_url: product.productUrl ?? null,
    external_product_id: product.externalProductId ?? null, external_variant_id: product.externalVariantId ?? null, name: product.name,
    image_url: product.imageUrl, category, color: product.color ?? null, size: product.size ?? null, price: product.price ?? null,
    currency: product.currency ?? null, variants: product.variants.slice(0, 50), visitor_id: visitorId ?? null,
  }).select("id").single();
  if (e1) return apiError(req, "session_failed", "Couldn't start the try-on.", 500);

  const { data: s, error: e2 } = await db.from("tryon_sessions").insert({
    integration_id: i.id, merchant_id: i.merchantId, product_context_id: ctx.id, mode, origin: `https://${g.hostname}`, visitor_id: visitorId ?? null,
  }).select("id").single();
  if (e2) return apiError(req, "session_failed", "Couldn't start the try-on.", 500);
  if (mode === "live_ar") await db.from("usage_logs").insert({ merchant_id: i.merchantId, integration_id: i.id, kind: "live_ar_session", credits: 0 });

  const token = signSessionToken({ sid: s.id, iid: i.id, mid: i.merchantId, org: g.hostname }, secret);
  return json(req, { sessionId: s.id, token, category }, 201);
}

import { CONSENT_TEXT_VERSION, IMAGE_RULES } from "@tryme/config";
import { canGenerate } from "@tryme/billing";
import { WIDGET_LIMITS } from "@tryme/integrations";
import { BUCKETS, paths, validateImage } from "@tryme/storage";
import { TryOnError, shopperMessage, startTryOn } from "@tryme/tryon-service";
import type { ProductCategory } from "@tryme/types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { tryOnDeps } from "@/lib/tryon-deps";
import { apiError, clientIp, json, preflight } from "@/lib/widget/http";
import { limited } from "@/lib/widget/limits";
import { authorizeSession } from "@/lib/widget/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = preflight;

/**
 * POST /api/widget/v1/tryons   (Authorization: Bearer <session token>, multipart: photo, consent)
 * Starts an AI photo try-on of the product the shopper is looking at, using the product image
 * from the merchant's own page. Costs 1 credit, charged only if a result is produced.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (await limited("tryons", ip, WIDGET_LIMITS.tryonsPerIp)) return apiError(req, "rate_limited", "Too many try-ons. Please wait a few minutes.", 429);
  const db = createSupabaseAdminClient();
  const auth = await authorizeSession(req, db);
  if (!auth.ok) return apiError(req, auth.code, auth.message, auth.status);
  const { claims, integration: i } = auth;

  // Billing and per-site daily cap, checked before we accept the upload.
  const { data: bal } = await db.from("credit_balances").select("balance, reserved").eq("merchant_id", i.merchantId).single();
  const can = canGenerate(i.subscription, bal ?? { balance: 0, reserved: 0 });
  if (!can.ok) return apiError(req, "unavailable", shopperMessage("insufficient_credits"), 402);
  const since = new Date(); since.setUTCHours(0, 0, 0, 0);
  const { count } = await db.from("tryon_jobs").select("id", { count: "exact", head: true }).eq("integration_id", i.id).gte("created_at", since.toISOString());
  if ((count ?? 0) >= i.settings.daily_tryon_limit) return apiError(req, "daily_limit", "Try-on is very busy today on this store. Please try again tomorrow.", 429);

  const form = await req.formData().catch(() => null);
  const file = form?.get("photo");
  if (!(file instanceof Blob)) return apiError(req, "photo_required", "Please choose a photo.", 422);
  if (form?.get("consent") !== "true") return apiError(req, "consent_required", "Please agree to photo processing first.", 403);
  const buf = new Uint8Array(await file.arrayBuffer());
  const check = validateImage(buf, IMAGE_RULES);
  if (!check.ok) return apiError(req, check.code, check.message, 422);

  const { data: session } = await db.from("tryon_sessions").select("id, product_context_id, product_context_sessions(name, image_url, category)").eq("id", claims.sid).single();
  const ctx = session?.product_context_sessions as unknown as { name: string; image_url: string; category: ProductCategory | null } | null;
  if (!session || !ctx) return apiError(req, "invalid_session", "Your try-on session expired. Please start again.", 401);
  const consentAt = new Date().toISOString();
  await db.from("tryon_sessions").update({ consent_at: consentAt, consent_text_version: CONSENT_TEXT_VERSION }).eq("id", session.id);

  const personPath = paths.tryonInput(i.merchantId, session.id, crypto.randomUUID(), check.ext);
  const up = await db.storage.from(BUCKETS.tryonInputs).upload(personPath, buf, { contentType: check.info.mime });
  if (up.error) return apiError(req, "upload_failed", "Couldn't upload your photo. Please try again.", 500);

  try {
    const job = await startTryOn(tryOnDeps(db, i.retentionHours), {
      merchantId: i.merchantId, integrationId: i.id, tryonSessionId: session.id, productContextId: session.product_context_id ?? undefined,
      productName: ctx.name, garmentImageUrl: ctx.image_url, category: ctx.category ?? undefined,
      enabledCategories: i.settings.enabled_categories, personImagePath: personPath, consentAt, source: "widget",
    });
    if (job.status === "failed") return json(req, { jobId: job.id, status: job.status, message: shopperMessage(job.errorCode) }, 200);
    return json(req, { jobId: job.id, status: job.status }, 202);
  } catch (e) {
    if (e instanceof TryOnError) return apiError(req, e.code, e.message, e.httpStatus);
    const code = (e as { code?: string }).code;
    if (code === "insufficient_credits") return apiError(req, "unavailable", shopperMessage(code), 402);
    if ((e as Error).name === "ProviderNotConfiguredError") return apiError(req, "not_configured", "Virtual try-on isn't available right now.", 503);
    console.error("[widget/tryons]", e);
    return apiError(req, "tryon_failed", shopperMessage(undefined), 500);
  }
}

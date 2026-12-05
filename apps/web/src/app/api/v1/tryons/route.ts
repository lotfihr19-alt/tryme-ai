import { CONSENT_TEXT_VERSION, IMAGE_RULES, inferCategory } from "@tryme/config";
import { canGenerate } from "@tryme/billing";
import { BUCKETS, paths, validateImage } from "@tryme/storage";
import { TryOnError, startTryOn } from "@tryme/tryon-service";
import { ProductContextSchema } from "@tryme/types";
import { authorizeApiKey, apiFail, apiJson } from "@/lib/developer-api";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { tryOnDeps } from "@/lib/tryon-deps";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Developer API, for custom storefronts and back ends.
 *   POST /api/v1/tryons
 *   Authorization: Bearer sk_live_…
 *   multipart/form-data: photo (file), product (JSON: name, imageUrl, pageUrl, category?, color?, size?…), consent=true
 * The product is passed per request and stored only as a temporary product context.
 */
export async function POST(req: Request) {
  const db = createSupabaseAdminClient();
  const auth = await authorizeApiKey(req, db, "tryon:write");
  if (!auth.ok) return auth.res;
  const i = auth.integration;

  const form = await req.formData().catch(() => null);
  if (!form) return apiFail("invalid_body", "Send multipart/form-data with photo, product and consent.", 400);
  if (form.get("consent") !== "true") return apiFail("consent_required", "consent=true is required: the shopper must agree to photo processing.", 403);
  let productRaw: unknown;
  try { productRaw = JSON.parse(String(form.get("product") ?? "")); } catch { productRaw = null; }
  const parsed = ProductContextSchema.safeParse({ source: "server_api", ...(productRaw as object) });
  if (!parsed.success) return apiFail("invalid_product", parsed.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; "), 422);
  const product = parsed.data;
  const pageHost = new URL(product.pageUrl).hostname;
  if (!i.domains.some((d) => d.verified && (pageHost === d.hostname || pageHost.endsWith(`.${d.hostname}`)))) {
    return apiFail("domain_not_verified", "product.pageUrl must be on a verified domain of this integration.", 403);
  }
  const file = form.get("photo");
  if (!(file instanceof Blob)) return apiFail("photo_required", "Attach the shopper photo as `photo`.", 422);
  const buf = new Uint8Array(await file.arrayBuffer());
  const check = validateImage(buf, IMAGE_RULES);
  if (!check.ok) return apiFail(check.code, check.message, 422);

  const { data: bal } = await db.from("credit_balances").select("balance, reserved").eq("merchant_id", i.merchantId).single();
  const can = canGenerate(i.subscription, bal ?? { balance: 0, reserved: 0 });
  if (!can.ok) return apiFail("insufficient_credits", can.reason ?? "Not enough credits.", 402);

  const category = product.category ?? inferCategory(product.categoryHint, product.name) ?? i.settings.default_category ?? undefined;
  const { data: ctx } = await db.from("product_context_sessions").insert({
    integration_id: i.id, merchant_id: i.merchantId, source: "server_api", page_url: product.pageUrl, product_url: product.productUrl ?? null,
    external_product_id: product.externalProductId ?? null, external_variant_id: product.externalVariantId ?? null, name: product.name,
    image_url: product.imageUrl, category: category ?? null, color: product.color ?? null, size: product.size ?? null,
    price: product.price ?? null, currency: product.currency ?? null, variants: product.variants.slice(0, 50),
  }).select("id").single();
  const consentAt = new Date().toISOString();
  const { data: session } = await db.from("tryon_sessions").insert({
    integration_id: i.id, merchant_id: i.merchantId, product_context_id: ctx?.id, origin: `https://${pageHost}`, consent_at: consentAt, consent_text_version: CONSENT_TEXT_VERSION,
  }).select("id").single();
  if (!ctx || !session) return apiFail("server_error", "Couldn't create the try-on.", 500);

  const personPath = paths.tryonInput(i.merchantId, session.id, crypto.randomUUID(), check.ext);
  const up = await db.storage.from(BUCKETS.tryonInputs).upload(personPath, buf, { contentType: check.info.mime });
  if (up.error) return apiFail("upload_failed", up.error.message, 500);
  try {
    const job = await startTryOn(tryOnDeps(db, i.retentionHours), {
      merchantId: i.merchantId, integrationId: i.id, tryonSessionId: session.id, productContextId: ctx.id, productName: product.name,
      garmentImageUrl: product.imageUrl, category, enabledCategories: i.settings.enabled_categories, personImagePath: personPath, consentAt, source: "api",
    });
    return apiJson({ id: job.id, status: job.status, error: job.errorCode ? { code: job.errorCode, message: job.errorMessage } : undefined }, 202);
  } catch (e) {
    if (e instanceof TryOnError) return apiFail(e.code, e.message, e.httpStatus);
    if ((e as { code?: string }).code === "insufficient_credits") return apiFail("insufficient_credits", "Not enough credits.", 402);
    return apiFail("server_error", (e as Error).message, 500);
  }
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createTryOnProvider } from "@tryme/ai-engine";
import { BUCKETS, paths } from "@tryme/storage";
import type { TryOnDeps, TryOnJob } from "@tryme/tryon-service";

type JobRow = {
  id: string; merchant_id: string; integration_id: string; tryon_session_id: string | null; product_context_id: string | null;
  product_name: string; category: TryOnJob["category"] | null; garment_image_url: string; person_image_path: string | null;
  status: TryOnJob["status"]; provider: string; provider_job_id: string | null; credits_reserved: number; source: TryOnJob["source"];
  error_code: string | null; error_message: string | null;
};

const fromRow = (r: JobRow, resultPaths?: string[]): TryOnJob => ({
  id: r.id, merchantId: r.merchant_id, integrationId: r.integration_id, tryonSessionId: r.tryon_session_id ?? undefined,
  productContextId: r.product_context_id ?? undefined, productName: r.product_name, category: r.category ?? undefined,
  garmentImageUrl: r.garment_image_url, personImagePath: r.person_image_path ?? "", status: r.status, provider: r.provider,
  providerJobId: r.provider_job_id ?? undefined, creditsReserved: r.credits_reserved, source: r.source,
  errorCode: r.error_code ?? undefined, errorMessage: r.error_message ?? undefined, resultPaths,
});

const toRow = (j: Partial<TryOnJob>) => {
  const r: Record<string, unknown> = {};
  if (j.merchantId !== undefined) r.merchant_id = j.merchantId;
  if (j.integrationId !== undefined) r.integration_id = j.integrationId;
  if (j.tryonSessionId !== undefined) r.tryon_session_id = j.tryonSessionId;
  if (j.productContextId !== undefined) r.product_context_id = j.productContextId;
  if (j.productName !== undefined) r.product_name = j.productName;
  if (j.category !== undefined) r.category = j.category;
  if (j.garmentImageUrl !== undefined) r.garment_image_url = j.garmentImageUrl;
  if (j.personImagePath !== undefined) r.person_image_path = j.personImagePath;
  if (j.status !== undefined) {
    r.status = j.status;
    if (j.status === "processing") r.started_at = new Date().toISOString();
    if (["succeeded", "failed", "canceled"].includes(j.status)) r.completed_at = new Date().toISOString();
  }
  if (j.provider !== undefined) r.provider = j.provider;
  if (j.providerJobId !== undefined) r.provider_job_id = j.providerJobId;
  if (j.source !== undefined) r.source = j.source;
  if (j.errorCode !== undefined) r.error_code = j.errorCode;
  if (j.errorMessage !== undefined) r.error_message = j.errorMessage?.slice(0, 500);
  return r;
};

/** Wires the try-on orchestration to Supabase (service role) and the configured AI provider. */
export function tryOnDeps(db: SupabaseClient, retentionHours: number): TryOnDeps {
  const provider = createTryOnProvider(process.env);
  const expiresAt = () => new Date(Date.now() + retentionHours * 3_600_000).toISOString();
  return {
    provider,
    repo: {
      async createJob(job) {
        const { data, error } = await db.from("tryon_jobs").insert({ ...toRow(job), provider_model: process.env.FASHN_MODEL ?? null }).select("*").single();
        if (error) throw new Error(error.message);
        return fromRow(data as JobRow);
      },
      async updateJob(id, patch) {
        if (patch.resultPaths?.length) {
          const { data: j } = await db.from("tryon_jobs").select("merchant_id").eq("id", id).single();
          const { error } = await db.from("tryon_results").insert(patch.resultPaths.map((p, i) => ({
            job_id: id, merchant_id: (j as { merchant_id: string }).merchant_id, storage_path: p, image_index: i, expires_at: expiresAt(),
          })));
          if (error) throw new Error(error.message);
        }
        const row = toRow(patch);
        const q = Object.keys(row).length ? db.from("tryon_jobs").update(row).eq("id", id).select("*").single() : db.from("tryon_jobs").select("*").eq("id", id).single();
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        return fromRow(data as JobRow, patch.resultPaths);
      },
      async getJob(id) {
        const { data } = await db.from("tryon_jobs").select("*").eq("id", id).maybeSingle();
        return data ? fromRow(data as JobRow) : null;
      },
      async reserveCredits(merchantId, jobId, amount) {
        const { error } = await db.rpc("reserve_credits", { p_merchant: merchantId, p_job: jobId, p_amount: amount });
        if (error) throw Object.assign(new Error(error.message), { code: error.hint === "insufficient_credits" ? "insufficient_credits" : "reserve_failed" });
      },
      async settleCredits(jobId, outcome) {
        const { error } = await db.rpc("settle_credits", { p_job: jobId, p_outcome: outcome });
        if (error) throw new Error(error.message);
      },
    },
    storage: {
      async signedUrl(bucket, path, ttl) {
        const { data, error } = await db.storage.from(bucket).createSignedUrl(path, ttl);
        if (error || !data) throw new Error(error?.message ?? "Could not sign URL");
        return data.signedUrl;
      },
      async persistResult(merchantId, jobId, index, sourceUrl) {
        const res = await fetch(sourceUrl);
        if (!res.ok) throw new Error(`Could not download result (${res.status})`);
        const type = res.headers.get("content-type") ?? "image/jpeg";
        const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
        const path = paths.tryonResult(merchantId, jobId, index, ext);
        const { error } = await db.storage.from(BUCKETS.tryonResults).upload(path, await res.arrayBuffer(), { contentType: type, upsert: true });
        if (error) throw new Error(error.message);
        return path;
      },
    },
  };
}

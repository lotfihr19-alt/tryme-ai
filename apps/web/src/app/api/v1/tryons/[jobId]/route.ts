import { BUCKETS } from "@tryme/storage";
import { advanceJob } from "@tryme/tryon-service";
import { authorizeApiKey, apiFail, apiJson } from "@/lib/developer-api";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { tryOnDeps } from "@/lib/tryon-deps";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/v1/tryons/:id: job status; `resultUrl` is a signed URL valid for 30 minutes. */
export async function GET(req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const db = createSupabaseAdminClient();
  const auth = await authorizeApiKey(req, db, "tryon:read");
  if (!auth.ok) return auth.res;
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return apiFail("not_found", "Try-on not found.", 404);
  const { data: owned } = await db.from("tryon_jobs").select("id").eq("id", jobId).eq("integration_id", auth.integration.id).maybeSingle();
  if (!owned) return apiFail("not_found", "Try-on not found.", 404);
  const job = await advanceJob(tryOnDeps(db, auth.integration.retentionHours), jobId);
  let resultUrl: string | undefined;
  if (job.status === "succeeded") {
    const { data: r } = await db.from("tryon_results").select("storage_path").eq("job_id", jobId).order("image_index").limit(1).maybeSingle();
    if (r) resultUrl = (await db.storage.from(BUCKETS.tryonResults).createSignedUrl(r.storage_path, 60 * 30)).data?.signedUrl;
  }
  return apiJson({ id: jobId, status: job.status, resultUrl, error: job.errorCode ? { code: job.errorCode, message: job.errorMessage } : undefined });
}

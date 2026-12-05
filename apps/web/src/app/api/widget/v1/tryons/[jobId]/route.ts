import { WIDGET_LIMITS } from "@tryme/integrations";
import { BUCKETS } from "@tryme/storage";
import { advanceJob, shopperMessage } from "@tryme/tryon-service";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { tryOnDeps } from "@/lib/tryon-deps";
import { apiError, clientIp, json, preflight } from "@/lib/widget/http";
import { limited } from "@/lib/widget/limits";
import { authorizeSession } from "@/lib/widget/session";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const OPTIONS = preflight;

/** GET /api/widget/v1/tryons/:jobId: polls the job; returns a short-lived signed URL of the result. */
export async function GET(req: Request, { params }: { params: Promise<{ jobId: string }> }) {
  if (await limited("poll", clientIp(req), WIDGET_LIMITS.pollPerIp)) return apiError(req, "rate_limited", "Too many requests.", 429);
  const { jobId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return apiError(req, "not_found", "Try-on not found.", 404);
  const db = createSupabaseAdminClient();
  const auth = await authorizeSession(req, db);
  if (!auth.ok) return apiError(req, auth.code, auth.message, auth.status);

  const { data: owned } = await db.from("tryon_jobs").select("id").eq("id", jobId).eq("tryon_session_id", auth.claims.sid).maybeSingle();
  if (!owned) return apiError(req, "not_found", "Try-on not found.", 404);

  const job = await advanceJob(tryOnDeps(db, auth.integration.retentionHours), jobId);
  if (job.status !== "succeeded") {
    return json(req, { jobId, status: job.status, message: job.status === "failed" || job.status === "canceled" ? shopperMessage(job.errorCode) : undefined });
  }
  const { data: result } = await db.from("tryon_results").select("storage_path").eq("job_id", jobId).order("image_index").limit(1).maybeSingle();
  if (!result) return json(req, { jobId, status: "processing" });
  const { data: signed } = await db.storage.from(BUCKETS.tryonResults).createSignedUrl(result.storage_path, 60 * 30);
  return json(req, { jobId, status: "succeeded", resultUrl: signed?.signedUrl });
}

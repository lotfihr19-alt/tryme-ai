import { BUCKETS } from "@tryme/storage";
import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Retention job (run hourly, e.g. Vercel Cron with `Authorization: Bearer $CRON_SECRET`).
 * Deletes shopper photos and results past the merchant's retention window, then expired
 * product contexts. Shopper images are never kept longer than the merchant's setting.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data: results } = await db.from("tryon_results").select("storage_path").lt("expires_at", now).limit(1000);
  if (results?.length) await db.storage.from(BUCKETS.tryonResults).remove(results.map((r) => r.storage_path));

  // Shopper photos: delete per merchant retention (hours).
  const { data: merchants } = await db.from("merchant_accounts").select("id, photo_retention_hours");
  let photos = 0;
  for (const m of merchants ?? []) {
    const cutoff = new Date(Date.now() - m.photo_retention_hours * 3_600_000).toISOString();
    const { data: jobs } = await db.from("tryon_jobs").select("id, person_image_path").eq("merchant_id", m.id).not("person_image_path", "is", null)
      .lt("created_at", cutoff).not("status", "in", "(queued,processing)").limit(1000);
    if (!jobs?.length) continue;
    await db.storage.from(BUCKETS.tryonInputs).remove(jobs.map((j) => j.person_image_path as string));
    await db.from("tryon_jobs").update({ person_image_path: null }).in("id", jobs.map((j) => j.id));
    photos += jobs.length;
  }
  const { data: purged } = await db.rpc("purge_expired");
  return NextResponse.json({ ok: true, results: results?.length ?? 0, photos, purged });
}

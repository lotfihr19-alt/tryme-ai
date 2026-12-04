import { Card, EmptyState } from "@tryme/ui";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { getMyStore, requireRole } from "@/lib/auth";
import { fmtDateTime } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Try-on history" };

export default async function TryOnHistoryPage() {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  const supabase = await createSupabaseServerClient();
  const { data: jobs, error } = await supabase
    .from("tryon_jobs")
    .select("id, status, source, provider, provider_model, credits_charged, error_code, created_at, completed_at, products(name)")
    .eq("store_id", store!.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  return (
    <div className="mx-auto max-w-[1180px]">
      <h1 className="text-[clamp(34px,4vw,48px)]">Try-on history</h1>
      <p className="mt-2 text-muted-foreground">Every try-on shoppers started on your products. Customer photos stay private and are never shown here.</p>
      {!jobs?.length ? (
        <EmptyState className="mt-8" title="No try-ons yet" body="When shoppers try on your products, each session appears here with its result status and credits used." />
      ) : (
        <Card className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead className="border-b text-sm text-muted-foreground">
              <tr><th className="px-5 py-3 font-medium">When</th><th className="px-3 py-3 font-medium">Product</th><th className="px-3 py-3 font-medium">Source</th><th className="px-3 py-3 font-medium">Status</th><th className="px-5 py-3 text-right font-medium">Credits</th></tr>
            </thead>
            <tbody className="divide-y">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="px-5 py-3 whitespace-nowrap">{fmtDateTime(j.created_at)}</td>
                  <td className="px-3 py-3">{(j.products as unknown as { name: string } | null)?.name ?? "Deleted product"}</td>
                  <td className="px-3 py-3 capitalize">{j.source}</td>
                  <td className="px-3 py-3"><StatusBadge status={j.status} />{j.error_code ? <span className="ml-2 text-xs text-muted-foreground">{j.error_code}</span> : null}</td>
                  <td className="px-5 py-3 text-right tabular-nums">{j.credits_charged}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

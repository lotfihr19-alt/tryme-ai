import { CATEGORY_META } from "@tryme/config";
import type { ProductCategory } from "@tryme/types";
import { Button, Card, EmptyState } from "@tryme/ui";
import { ImageOff, Plus } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { getMyStore, requireRole } from "@/lib/auth";
import { fmtDate, fmtMoney } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  const { created } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: products, error } = await supabase
    .from("products")
    .select("id, name, category, price, currency, status, created_at, product_images(storage_path, is_primary), product_variants(stock)")
    .eq("store_id", store!.id)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  const imgUrl = (path: string) => supabase.storage.from("product-images").getPublicUrl(path).data.publicUrl;

  return (
    <div className="mx-auto max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(34px,4vw,48px)]">Products</h1>
        <Button asChild variant="signal"><Link href="/dashboard/products/new"><Plus />Add product</Link></Button>
      </div>
      {created ? <p role="status" className="mt-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">Product saved.</p> : null}
      {!products?.length ? (
        <EmptyState className="mt-8" title="Your catalogue is empty" body="Add products with clear photos. Active products can be tried on by shoppers." action={<Button asChild><Link href="/dashboard/products/new">Add a product</Link></Button>} />
      ) : (
        <Card className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead className="border-b text-sm text-muted-foreground">
              <tr><th className="px-5 py-3 font-medium">Product</th><th className="px-3 py-3 font-medium">Category</th><th className="px-3 py-3 text-right font-medium">Price</th><th className="px-3 py-3 text-right font-medium">Stock</th><th className="px-3 py-3 font-medium">Status</th><th className="px-5 py-3 font-medium">Added</th></tr>
            </thead>
            <tbody className="divide-y">
              {products.map((p) => {
                const primary = p.product_images.find((i) => i.is_primary) ?? p.product_images[0];
                const stock = p.product_variants.reduce((a, v) => a + v.stock, 0);
                return (
                  <tr key={p.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                          {primary ? <img src={imgUrl(primary.storage_path)} alt="" className="size-full object-cover" /> : <ImageOff className="size-4 text-muted-foreground" aria-label="No image" />}
                        </div>
                        <span className="font-semibold">{p.name}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3">{CATEGORY_META[p.category as ProductCategory].label}</td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">{fmtMoney(Number(p.price), p.currency)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{p.product_variants.length ? stock : "—"}</td>
                    <td className="px-3 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3 whitespace-nowrap text-muted-foreground">{fmtDate(p.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

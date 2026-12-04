"use server";
import { IMAGE_RULES } from "@tryme/config";
import { BUCKETS, paths, validateImage } from "@tryme/storage";
import { ProductInputSchema, VariantInputSchema } from "@tryme/types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMyStore, requireRole } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface ProductFormState { error?: string; fieldErrors?: Record<string, string> }

const PRODUCT_IMAGE_RULES = { ...IMAGE_RULES, minWidth: 400, minHeight: 400 };
const MAX_IMAGES = 8;

export async function createProductAction(_: ProductFormState, form: FormData): Promise<ProductFormState> {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  if (!store) return { error: "No store found for your account." };

  const parsed = ProductInputSchema.safeParse({
    name: form.get("name"), description: form.get("description") ?? "", category: form.get("category"),
    price: form.get("price"), currency: form.get("currency") || store.default_currency,
    externalUrl: form.get("externalUrl") ?? "", status: form.get("status") ?? "draft",
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;

  // Variants: comma-separated colours x sizes
  const colors = String(form.get("colors") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const sizes = String(form.get("sizes") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 20);
  const stock = Number(form.get("stockPerVariant") ?? 0);
  const variants = (colors.length ? colors : [undefined]).flatMap((color) => (sizes.length ? sizes : [undefined]).map((size) => ({ color, size, stock })))
    .filter((v) => v.color || v.size);
  const vCheck = variants.map((v) => VariantInputSchema.safeParse(v));
  if (vCheck.some((v) => !v.success)) fieldErrors.colors = "Colours and sizes must be short names separated by commas; stock must be 0 or more.";

  // Images: validate bytes server-side
  const files = form.getAll("images").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_IMAGES + 1);
  if (files.length > MAX_IMAGES) fieldErrors.images = `Up to ${MAX_IMAGES} images per product.`;
  const images: { bytes: Uint8Array; ext: string; mime: string; width: number; height: number }[] = [];
  for (const f of files.slice(0, MAX_IMAGES)) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const check = validateImage(bytes, PRODUCT_IMAGE_RULES);
    if (!check.ok) { fieldErrors.images = `${f.name}: ${check.message}`; break; }
    images.push({ bytes, ext: check.ext, mime: check.info.mime, width: check.info.width, height: check.info.height });
  }
  if (Object.keys(fieldErrors).length || !parsed.success) return { fieldErrors };

  const supabase = await createSupabaseServerClient();
  const d = parsed.data;
  const { data: product, error } = await supabase.from("products").insert({
    store_id: store.id, name: d.name, description: d.description, category: d.category, price: d.price,
    currency: d.currency, status: d.status, external_url: d.externalUrl || null,
  }).select("id").single();
  if (error || !product) return { error: error?.message ?? "Could not save the product." };

  const uploaded: string[] = [];
  try {
    for (const [i, img] of images.entries()) {
      const path = paths.productImage(store.id, product.id, crypto.randomUUID(), img.ext);
      const { error: upErr } = await supabase.storage.from(BUCKETS.productImages).upload(path, img.bytes, { contentType: img.mime, upsert: false });
      if (upErr) throw upErr;
      uploaded.push(path);
      const { error: rowErr } = await supabase.from("product_images").insert({
        product_id: product.id, store_id: store.id, storage_path: path, position: i, is_primary: i === 0, width: img.width, height: img.height,
      });
      if (rowErr) throw rowErr;
    }
    if (variants.length) {
      const { error: vErr } = await supabase.from("product_variants").insert(
        variants.map((v) => ({ product_id: product.id, store_id: store.id, color: v.color ?? null, size: v.size ?? null, stock: v.stock })),
      );
      if (vErr) throw vErr;
    }
  } catch (e) {
    // Roll back so we never leave half-created products or orphan files.
    if (uploaded.length) await supabase.storage.from(BUCKETS.productImages).remove(uploaded);
    await supabase.from("products").delete().eq("id", product.id);
    return { error: `Saving failed: ${(e as Error).message}` };
  }

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/products");
  redirect("/dashboard/products?created=1");
}

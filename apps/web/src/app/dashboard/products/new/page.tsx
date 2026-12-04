import { getMyStore, requireRole } from "@/lib/auth";
import { createProductAction } from "./actions";
import { ProductForm } from "./product-form";

export const metadata = { title: "Add product" };

export default async function NewProductPage() {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  return (
    <div className="mx-auto max-w-[1180px]">
      <h1 className="mb-8 text-[clamp(34px,4vw,48px)]">Add a product</h1>
      <ProductForm action={createProductAction} currency={store?.default_currency ?? "EUR"} />
    </div>
  );
}

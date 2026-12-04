import { getMyStore, requireRole } from "@/lib/auth";
import { updateStoreAction } from "./actions";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Store settings" };

export default async function SettingsPage() {
  await requireRole("merchant", "super_admin");
  const store = await getMyStore();
  return (
    <div className="mx-auto max-w-[760px]">
      <h1 className="mb-8 text-[clamp(34px,4vw,48px)]">Store settings</h1>
      <SettingsForm store={store!} action={updateStoreAction} />
    </div>
  );
}

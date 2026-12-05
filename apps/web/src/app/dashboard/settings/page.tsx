import { PageHeader } from "@/components/dashboard/page-header";
import { requireMerchant } from "@/lib/auth";
import { updateAccountAction } from "./actions";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "Account settings" };

export default async function SettingsPage() {
  const { me, merchant } = await requireMerchant();
  return (
    <div className="max-w-[820px]">
      <PageHeader title="Account settings" />
      <SettingsForm action={updateAccountAction} v={{
        fullName: me.fullName, email: me.email, companyName: merchant.company_name, billingEmail: merchant.billing_email ?? "",
        country: merchant.country ?? "", photoRetentionHours: merchant.photo_retention_hours,
      }} />
    </div>
  );
}

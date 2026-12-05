import "server-only";
import { cache } from "react";
import { createSupabaseServerClient } from "./supabase/server";

export interface PlanFeatures { planId: string | null; planName: string; status: string | null; analytics: boolean; liveAr: boolean; api: boolean; removeBranding: boolean; maxIntegrations: number; periodEnd: string | null }

export const getPlanFeatures = cache(async (merchantId: string): Promise<PlanFeatures> => {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("subscriptions").select("plan_id, status, current_period_end, plans(name, features, max_integrations)")
    .eq("merchant_id", merchantId).neq("status", "canceled").maybeSingle();
  const plan = (data?.plans ?? null) as unknown as { name: string; features: Record<string, boolean>; max_integrations: number } | null;
  const f = plan?.features ?? {};
  return {
    planId: data?.plan_id ?? null, planName: plan?.name ?? "No plan", status: data?.status ?? null, periodEnd: data?.current_period_end ?? null,
    analytics: !!f.analytics, liveAr: !!f.live_ar, api: !!f.api, removeBranding: !!f.remove_branding, maxIntegrations: plan?.max_integrations ?? 1,
  };
});

import "server-only";
import type { Role } from "@tryme/types";
import { redirect } from "next/navigation";
import { cache } from "react";
import { supabaseReady } from "./env";
import { createSupabaseServerClient } from "./supabase/server";

export interface SessionProfile {
  id: string;
  email: string;
  role: Role;
  fullName: string;
}

export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  if (!supabaseReady) return null;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", user.id).single();
  if (!profile) return null;
  return { id: user.id, email: user.email ?? "", role: profile.role as Role, fullName: profile.full_name };
});

export function homeFor(role: Role) {
  return role === "super_admin" ? "/admin" : role === "merchant" ? "/dashboard" : "/account";
}

/** Server-side role gate. RLS still protects the data; this protects the pages. */
export async function requireRole(...roles: Role[]): Promise<SessionProfile> {
  const me = await getSessionProfile();
  if (!me) redirect(supabaseReady ? "/login" : "/login?setup=1");
  if (!roles.includes(me.role)) redirect(homeFor(me.role));
  return me;
}

export const getMyStore = cache(async () => {
  const supabase = await createSupabaseServerClient();
  const me = await getSessionProfile();
  if (!me) return null;
  const { data } = await supabase
    .from("stores")
    .select("id, name, slug, description, website_url, default_currency, photo_retention_days, logo_path, is_suspended")
    .eq("owner_id", me.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return data;
});

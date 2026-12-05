"use server";
import { generateSecretKey, generateSiteKey, normalizeHostname } from "@tryme/integrations";
import { IntegrationInputSchema } from "@tryme/types";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMerchant } from "@/lib/auth";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { loadIntegrationById, runVerification } from "@/lib/widget/integration";

export interface ActionState { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; message?: string; secret?: string }

/** Confirms the integration belongs to the signed-in merchant (RLS read). */
async function ownIntegration(id: string) {
  const { merchant } = await requireMerchant();
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("website_integrations").select("id, merchant_id").eq("id", id).eq("merchant_id", merchant.id).maybeSingle();
  if (!data) throw new Error("Website not found");
  return { merchant, supabase };
}

export async function createIntegrationAction(_: ActionState, form: FormData): Promise<ActionState> {
  const { merchant } = await requireMerchant();
  const parsed = IntegrationInputSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const fe: Record<string, string> = {};
    for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
    return { fieldErrors: fe };
  }
  const hostname = normalizeHostname(parsed.data.domain);
  if (!hostname || hostname === "localhost") return { fieldErrors: { domain: "Enter your store's public domain, like mystore.com" } };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("website_integrations")
    .insert({ merchant_id: merchant.id, name: parsed.data.name, platform: parsed.data.platform })
    .select("id").single();
  if (error) return { error: error.hint === "integration_limit" ? error.message : `Couldn't add the website: ${error.message}` };
  const apex = hostname.replace(/^www\./, "");
  const { error: e2 } = await supabase.from("integration_domains").insert({ integration_id: data.id, merchant_id: merchant.id, hostname: apex, is_primary: true });
  if (e2) return { error: e2.message };
  if (parsed.data.platform === "shopify") {
    await supabase.from("integration_settings").update({ product_url_patterns: ["/products/"] }).eq("integration_id", data.id);
  } else if (parsed.data.platform === "woocommerce") {
    await supabase.from("integration_settings").update({ product_url_patterns: ["/product/"] }).eq("integration_id", data.id);
  }
  revalidatePath("/dashboard", "layout");
  redirect(`/dashboard/install?site=${data.id}&new=1`);
}

export async function addDomainAction(_: ActionState, form: FormData): Promise<ActionState> {
  const id = String(form.get("integrationId"));
  const { merchant, supabase } = await ownIntegration(id);
  const hostname = normalizeHostname(String(form.get("hostname") ?? ""));
  if (!hostname) return { fieldErrors: { hostname: "Enter a domain like shop.example.com" } };
  const { error } = await supabase.from("integration_domains").insert({
    integration_id: id, merchant_id: merchant.id, hostname, include_subdomains: form.get("includeSubdomains") === "on",
  });
  if (error) return { error: error.code === "23505" ? "That domain is already on this website." : error.message };
  revalidatePath(`/dashboard/integrations/${id}`);
  return { ok: true, message: `${hostname} added. Verify it to turn the widget on there.` };
}

export async function removeDomainAction(form: FormData) {
  const id = String(form.get("integrationId"));
  const { supabase } = await ownIntegration(id);
  await supabase.from("integration_domains").delete().eq("id", String(form.get("domainId"))).eq("integration_id", id);
  revalidatePath(`/dashboard/integrations/${id}`);
}

export async function verifyDomainAction(_: ActionState, form: FormData): Promise<ActionState> {
  const id = String(form.get("integrationId"));
  await ownIntegration(id);
  const admin = createSupabaseAdminClient();
  const integration = await loadIntegrationById(admin, id);
  if (!integration) return { error: "Website not found" };
  const r = await runVerification(admin, integration, String(form.get("domainId")));
  revalidatePath("/dashboard", "layout");
  return r.verified ? { ok: true, message: "Domain verified. The Try-On button is now live on this domain." } : { error: r.error ?? "Not verified yet." };
}

export async function setStatusAction(form: FormData) {
  const id = String(form.get("integrationId"));
  const status = String(form.get("status"));
  if (!["active", "paused"].includes(status)) return;
  const { supabase } = await ownIntegration(id);
  await supabase.from("website_integrations").update({ status }).eq("id", id);
  revalidatePath("/dashboard", "layout");
}

export async function renameIntegrationAction(form: FormData) {
  const id = String(form.get("integrationId"));
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 80) return;
  const { supabase } = await ownIntegration(id);
  await supabase.from("website_integrations").update({ name }).eq("id", id);
  revalidatePath("/dashboard", "layout");
}

/** New public key: the old snippet stops working immediately, so the merchant must update it. */
export async function rotateSiteKeyAction(form: FormData) {
  const id = String(form.get("integrationId"));
  const { merchant } = await ownIntegration(id);
  const admin = createSupabaseAdminClient();
  await admin.from("website_integrations").update({ public_site_key: generateSiteKey(), last_seen_at: null }).eq("id", id);
  await admin.from("integration_domains").update({ verified_at: null, verification_method: null }).eq("integration_id", id).eq("verification_method", "html_snippet");
  await admin.from("audit_logs").insert({ merchant_id: merchant.id, action: "site_key.rotated", target_table: "website_integrations", target_id: id });
  revalidatePath("/dashboard", "layout");
}

export async function createApiKeyAction(_: ActionState, form: FormData): Promise<ActionState> {
  const id = String(form.get("integrationId"));
  const { merchant, me } = { ...(await ownIntegration(id)), me: (await requireMerchant()).me };
  const name = String(form.get("name") ?? "").trim() || "Server key";
  const { key, prefix, hash } = generateSecretKey();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("integration_api_keys").insert({ integration_id: id, merchant_id: merchant.id, name: name.slice(0, 60), key_prefix: prefix, key_hash: hash, created_by: me.id });
  if (error) return { error: error.message };
  await admin.from("audit_logs").insert({ actor_id: me.id, merchant_id: merchant.id, action: "api_key.created", target_table: "integration_api_keys", target_id: prefix });
  revalidatePath(`/dashboard/integrations/${id}`);
  return { ok: true, secret: key };
}

export async function revokeApiKeyAction(form: FormData) {
  const id = String(form.get("integrationId"));
  const { supabase } = await ownIntegration(id);
  await supabase.from("integration_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", String(form.get("keyId"))).eq("integration_id", id);
  revalidatePath(`/dashboard/integrations/${id}`);
}

export async function deleteIntegrationAction(form: FormData) {
  const id = String(form.get("integrationId"));
  if (form.get("confirm") !== "delete") return;
  const { supabase } = await ownIntegration(id);
  await supabase.from("website_integrations").delete().eq("id", id);
  revalidatePath("/dashboard", "layout");
  redirect("/dashboard/integrations");
}

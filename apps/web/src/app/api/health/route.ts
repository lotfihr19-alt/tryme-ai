import { providerStatus } from "@tryme/ai-engine";
import { NextResponse } from "next/server";
import { supabaseReady } from "@/lib/env";

/** Reports which integrations are configured. Never returns secret values. */
export function GET() {
  const ai = providerStatus(process.env);
  return NextResponse.json({
    ok: true,
    supabase: supabaseReady,
    serviceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    tryonProvider: { id: ai.provider, configured: ai.configured, model: process.env.FASHN_MODEL ?? "tryon-v1.6" },
  });
}

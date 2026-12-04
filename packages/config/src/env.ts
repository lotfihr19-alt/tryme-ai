import { z } from "zod";

/** Variables safe to expose to the browser (NEXT_PUBLIC_*). */
export const PublicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url().optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20).optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
});

/** Server-only variables. Never import this into client components. */
export const ServerEnvSchema = PublicEnvSchema.extend({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20).optional(),
  TRYON_PROVIDER: z.enum(["fashn", "none"]).default("fashn"),
  FASHN_API_KEY: z.string().min(10).optional(),
  FASHN_MODEL: z.enum(["tryon-v1.6", "tryon-max"]).default("tryon-v1.6"),
  FASHN_BASE_URL: z.string().url().default("https://api.fashn.ai"),
  REDIS_URL: z.string().optional(),
});

export type ServerEnv = z.infer<typeof ServerEnvSchema>;

export function readServerEnv(source: Record<string, string | undefined> = process.env): ServerEnv {
  return ServerEnvSchema.parse(source);
}

export function isSupabaseConfigured(env: { NEXT_PUBLIC_SUPABASE_URL?: string; NEXT_PUBLIC_SUPABASE_ANON_KEY?: string }) {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

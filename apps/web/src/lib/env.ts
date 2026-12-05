import { isSupabaseConfigured } from "@tryme/config";

/** Public config, inlined at build time by Next. Safe in client and server code. */
export const publicEnv = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
};

export const supabaseReady = isSupabaseConfigured({
  NEXT_PUBLIC_SUPABASE_URL: publicEnv.supabaseUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: publicEnv.supabaseAnonKey,
});

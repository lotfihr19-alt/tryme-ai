import type { NextConfig } from "next";

const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : undefined;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  transpilePackages: ["@tryme/ui", "@tryme/types", "@tryme/config", "@tryme/ai-engine", "@tryme/billing", "@tryme/storage", "@tryme/integrations", "@tryme/tryon-service"],
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  images: supabaseHost ? { remotePatterns: [{ protocol: "https", hostname: supabaseHost }] } : undefined,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The widget script and its API are loaded cross-origin by merchants' websites.
      { source: "/:file(widget.js)", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }, { key: "Access-Control-Allow-Origin", value: "*" }] },
      { source: "/v1/widget.js", headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" }, { key: "Cross-Origin-Resource-Policy", value: "cross-origin" }, { key: "Access-Control-Allow-Origin", value: "*" }] },
      { source: "/api/widget/:path*", headers: [{ key: "Cross-Origin-Resource-Policy", value: "cross-origin" }] },
    ];
  },
};

export default config;

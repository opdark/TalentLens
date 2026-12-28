import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Classic dynamic rendering: signed-in pages read cookies per request (see BUILD_PLAN.md).
  serverExternalPackages: ["unpdf", "mammoth"],
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
  async headers() {
    const headers = securityHeaders({ supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, dev: process.env.NODE_ENV !== "production" });
    return [{ source: "/:path*", headers }];
  },
};

export default nextConfig;

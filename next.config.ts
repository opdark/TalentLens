import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering: signed-in pages read cookies per request (see BUILD_PLAN.md).
  serverExternalPackages: ["unpdf", "mammoth"],
  experimental: {
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default nextConfig;

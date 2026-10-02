import type { NextConfig } from "next";

const API_TARGET = process.env.API_PROXY_TARGET || "https://fbr-inv.vercel.app";

const nextConfig: NextConfig = {
  typescript: { ignoreBuildErrors: true },
  skipTrailingSlashRedirect: true,
  output: "standalone",
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_TARGET}/api/:path*` },
    ];
  },
};

export default nextConfig;

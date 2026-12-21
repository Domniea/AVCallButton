import os from "node:os";
import type { NextConfig } from "next";

function lanDevOrigins(): string[] {
  const origins = new Set<string>();
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const addr of addrs ?? []) {
      if (addr.family === "IPv4" && !addr.internal) origins.add(addr.address);
    }
  }
  return [...origins];
}

const nextConfig: NextConfig = {
  transpilePackages: ["@av/ui"],
  allowedDevOrigins: lanDevOrigins(),
  experimental: {
    optimizePackageImports: ["@chakra-ui/react"],
  },
};

export default nextConfig;

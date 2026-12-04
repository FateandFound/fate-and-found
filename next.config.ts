import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/fate-and-found",
  images: { unoptimized: true },
};

export default nextConfig;

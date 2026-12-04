import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/fate-and-found",
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;

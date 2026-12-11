import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  // This is the account's root GitHub Pages site, so it must not use
  // the project-site /fate-and-found base path.
  trailingSlash: true,
  images: { unoptimized: true },
};

export default nextConfig;

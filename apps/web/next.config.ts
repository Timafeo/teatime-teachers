import type { NextConfig } from "next";

const shareBasePath = process.env.TEATIME_BASE_PATH || "";


const nextConfig: NextConfig = {
  output: "standalone",
  ...(shareBasePath ? { basePath: shareBasePath } : {}),
  transpilePackages: ["@teatime/db", "@teatime/client-ai"],
  env: {
    TEATIME_PUBLIC_PREFIX: shareBasePath,
  },
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
};

export default nextConfig;

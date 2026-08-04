import type { NextConfig } from "next";
import { validateEnv } from "./src/lib/env";

// Validate required environment variables at build/startup time.
// In production, this throws immediately if any required var is missing.
validateEnv();

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;

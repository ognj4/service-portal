import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Slike i dokumenti se šalju kroz Server Action (slika do 10 MB, nekoliko odjednom;
  // dokument do 50 MB). Podrazumevano je 1 MB, a proxy (src/proxy.ts) propušta 10 MB.
  experimental: {
    serverActions: { bodySizeLimit: "55mb" },
    proxyClientMaxBodySize: "55mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

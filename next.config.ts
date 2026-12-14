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
  // Bezbednosna zaglavlja za sve stranice i fajlove.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Portal se ne prikazuje u tuđem <iframe> (zaštita od clickjacking-a).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          // Browser ne pogađa vrstu fajla (npr. ne izvršava upload kao skriptu).
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          // Samo HTTPS, dve godine (browser zanemaruje ovo na http://localhost).
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  poweredByHeader: false,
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

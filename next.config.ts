import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Images and documents are sent through a Server Action (images up to 10 MB, several at once;
  // documents up to 50 MB). The default is 1 MB, and the proxy (src/proxy.ts) allows 10 MB.
  // Next.js reads these bodies into memory, so server.mjs refuses anything over 1 MB without
  // a valid session, and anything over 55 MB, before Next.js reads it.
  experimental: {
    serverActions: { bodySizeLimit: "55mb" },
    proxyClientMaxBodySize: "55mb",
  },
  // Security headers for all pages and files.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // The portal can't be shown inside someone else's <iframe> (protects against clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" },
          // The browser doesn't guess the file type (e.g. won't run an upload as a script).
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          // Other sites can't open the portal in a window they control, nor embed its files.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          // HTTPS only, for two years (browsers ignore this on http://localhost).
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

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The link preview images read these fonts at request time; make sure Vercel ships them.
  outputFileTracingIncludes: { "/**/opengraph-image": ["./src/assets/fonts/**"] },
  // The site font never changes under the same name, so browsers can keep it for a year.
  async headers() {
    return [
      { source: "/fonts/:file*.woff2", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Basic protections on every page: no framing by other sites, no guessing file types, short referrers.
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=(), usb=()" },
        ],
      },
    ];
  },
};

export default nextConfig;

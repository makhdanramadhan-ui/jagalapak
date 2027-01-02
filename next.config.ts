import type { NextConfig } from "next";

const HEADERS_DOKUMEN = [
  { key: "Cache-Control", value: "private, no-store" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  redirects: async () => [{ source: "/toko", destination: "/", permanent: false }],
  headers: async () => [
    { source: "/nota/:path*", headers: HEADERS_DOKUMEN },
    { source: "/lacak/:path*", headers: HEADERS_DOKUMEN },
  ],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/foto/**" }],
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

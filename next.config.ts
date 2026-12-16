import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // On Vercel, covers load straight from Open Library so they don't use the
    // free plan's image-optimization allowance. Locally nothing changes.
    unoptimized: process.env.VERCEL === "1",
    // Only Open Library covers, fetched by cover ID, may be shown.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "covers.openlibrary.org",
        pathname: "/b/id/**",
        search: "?default=false",
      },
    ],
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

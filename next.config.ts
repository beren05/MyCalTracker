import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // false = legacy *full* prefetch: a prefetched route includes its dynamic data
  // (Supabase reads), so tabs open with real content instead of skeletons.
  // The bottom nav keeps all tabs prefetched (see bottom-nav.tsx). Revisit when
  // moving data reads to 'use cache: private' (next major removes this flag).
  partialPrefetching: false,
  experimental: {
    // Keep visited pages in the browser for 5 min so switching tabs is instant.
    // Every server action purges this cache (see `invalidate()` in src/app/actions.ts).
    staleTimes: { dynamic: 300 },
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

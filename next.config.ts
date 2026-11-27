import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Keep visited pages in the browser for 5 min so switching tabs is instant.
    // Every server action purges this cache (see `invalidate()` in src/app/actions.ts).
    staleTimes: { dynamic: 300 },
  },
  async headers() {
    return [
      {
        // The Apple Health shortcut (Settings → Apple Health). Served as a download
        // named after the shortcut, so it imports as "MyCal Health Sync" — the name
        // the "run now" button (shortcuts://run-shortcut) looks up.
        source: "/MyCal.shortcut",
        headers: [
          { key: "Content-Type", value: "application/octet-stream" },
          { key: "Content-Disposition", value: 'attachment; filename="MyCal Health Sync.shortcut"' },
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
    ];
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

"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const MIN_AWAY_MS = 60_000;

/**
 * Pages are client-cached for a few minutes. When the app comes back to the
 * foreground after a while (e.g. reopening the home-screen app in the morning),
 * refresh so the current day and any data changed elsewhere are up to date.
 */
export function RefreshOnFocus() {
  const router = useRouter();

  useEffect(() => {
    let hiddenAt = 0;
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > MIN_AWAY_MS) {
        router.refresh();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  return null;
}

"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Thin top bar shown from the moment an in-app link is tapped until the new URL
 * renders, so slow navigations never feel like an ignored tap.
 * Reads the URL, so it must be rendered inside <Suspense>.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const current = search ? `${pathname}?${search}` : pathname;
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      const next = url.search ? `${url.pathname}${url.search}` : url.pathname;
      if (next !== current) setTarget(next);
    }
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [current]);

  // Arrived: forget the target (render-time state adjustment, no effect needed),
  // so a later programmatic navigation can't leave the bar stuck on.
  if (target !== null && target === current) setTarget(null);
  if (target === null || target === current) return null;

  return (
    <div
      role="progressbar"
      aria-label="טוען"
      className="pointer-events-none fixed inset-x-0 z-50 h-0.5"
      style={{ top: "env(safe-area-inset-top)" }}
    >
      <div
        className="h-full origin-right bg-accent"
        style={{ animation: "nav-progress 4s cubic-bezier(0.1, 0.7, 0.2, 1) forwards" }}
      />
    </div>
  );
}

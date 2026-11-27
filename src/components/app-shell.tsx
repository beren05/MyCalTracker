"use client";

import { useEffect, useState, type ReactNode } from "react";

type Viewport = { height: number; offsetTop: number; keyboard: boolean };

/**
 * Pins the app frame to the *visible* viewport.
 *
 * iOS doesn't resize the page when the on-screen keyboard opens: it shrinks the
 * visual viewport and scrolls the whole page up to reveal the focused input,
 * dragging everything with it. Here the frame follows `window.visualViewport`
 * (height = space above the keyboard, translated back by the scroll offset), so
 * only the content area shrinks and the input sits right on the keyboard.
 * While the keyboard is open, `data-keyboard` hides the bottom nav.
 */
export function AppShell({ children, nav }: { children: ReactNode; nav: ReactNode }) {
  const [vp, setVp] = useState<Viewport | null>(null);

  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const update = () => {
      if (v.scale > 1.01) return setVp(null); // pinch-zoomed: let the browser handle it
      setVp({
        height: v.height,
        offsetTop: v.offsetTop,
        keyboard: window.innerHeight - v.height > 120,
      });
    };
    const raf = requestAnimationFrame(update);
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("resize", update);
      v.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div
      data-keyboard={vp?.keyboard ? "true" : "false"}
      className="group/shell fixed inset-x-0 top-0 flex flex-col pt-[env(safe-area-inset-top)]"
      style={{
        height: vp ? `${vp.height}px` : "100dvh",
        transform: vp?.offsetTop ? `translateY(${vp.offsetTop}px)` : undefined,
      }}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        {children}
      </div>
      <div className="shrink-0 group-data-[keyboard=true]/shell:hidden">{nav}</div>
    </div>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";

type Viewport = { height: number; offsetTop: number; keyboard: boolean };

/**
 * Pins the app frame to the screen.
 *
 * - Keyboard closed: `top: 0; bottom: 0`. (The empty strip under the nav in the
 *   iOS home-screen app came from the "black-translucent" status bar style, see
 *   `appleWebApp` in the root layout, not from this frame.)
 * - Keyboard open: iOS doesn't resize the page; it shrinks the visual viewport
 *   and scrolls the whole page up. The frame follows `window.visualViewport`
 *   (height = space above the keyboard, translated back by the scroll offset),
 *   so only the content area shrinks and the input sits right on the keyboard.
 *   `data-keyboard` hides the bottom nav meanwhile.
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

  const keyboard = vp?.keyboard ?? false;
  return (
    <div
      data-keyboard={keyboard ? "true" : "false"}
      className="group/shell fixed inset-x-0 top-0 flex flex-col pt-[env(safe-area-inset-top)]"
      style={
        keyboard
          ? {
              height: `${vp!.height}px`,
              transform: vp!.offsetTop ? `translateY(${vp!.offsetTop}px)` : undefined,
            }
          : { bottom: 0 }
      }
    >
      {/* overflow-x-hidden: nothing may make the page scroll sideways. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain">
        {children}
      </div>
      <div className="shrink-0 group-data-[keyboard=true]/shell:hidden">{nav}</div>
    </div>
  );
}

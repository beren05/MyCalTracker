"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

type Viewport = {
  height: number;
  offsetTop: number;
  keyboard: boolean;
  /** Full device height in CSS px, when running as a home-screen app. */
  screenHeight: number | null;
};

/** Launched from the iOS home screen (no Safari UI)? */
function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iOS reports screen size in portrait regardless of rotation. */
function screenHeight() {
  const { width, height } = window.screen;
  return window.matchMedia("(orientation: landscape)").matches
    ? Math.min(width, height)
    : Math.max(width, height);
}

/**
 * Pins the app frame to the screen.
 *
 * - Keyboard open: iOS doesn't resize the page; it shrinks the visual viewport
 *   and scrolls the whole page up. The frame follows `window.visualViewport`
 *   (height = space above the keyboard, translated back by the scroll offset),
 *   so only the content area shrinks and the input sits right on the keyboard.
 *   `data-keyboard` hides the bottom nav meanwhile.
 * - Home-screen app: iOS sizes the layout viewport as if Safari's bottom toolbar
 *   were still there, so `bottom: 0` / `100dvh` stop short and leave an empty
 *   strip under the nav. The frame takes the full screen height instead.
 * - Safari tab: plain `top: 0; bottom: 0` (Safari's own toolbar sits below).
 */
export function AppShell({ children, nav }: { children: ReactNode; nav: ReactNode }) {
  const [vp, setVp] = useState<Viewport | null>(null);

  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const standalone = isStandalone();
    const update = () => {
      if (v.scale > 1.01) return setVp(null); // pinch-zoomed: let the browser handle it
      setVp({
        height: v.height,
        offsetTop: v.offsetTop,
        keyboard: window.innerHeight - v.height > 120,
        screenHeight: standalone ? screenHeight() : null,
      });
    };
    const raf = requestAnimationFrame(update);
    v.addEventListener("resize", update);
    v.addEventListener("scroll", update);
    window.addEventListener("orientationchange", update);
    return () => {
      cancelAnimationFrame(raf);
      v.removeEventListener("resize", update);
      v.removeEventListener("scroll", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  const keyboard = vp?.keyboard ?? false;
  let style: CSSProperties;
  if (keyboard) {
    style = {
      height: `${vp!.height}px`,
      transform: vp!.offsetTop ? `translateY(${vp!.offsetTop}px)` : undefined,
    };
  } else if (vp?.screenHeight) {
    style = { height: `${vp.screenHeight}px` };
  } else {
    style = { bottom: 0 };
  }

  return (
    <div
      data-keyboard={keyboard ? "true" : "false"}
      // standalone: fallback until the effect runs (first paint), same idea in CSS.
      className="group/shell fixed inset-x-0 top-0 flex flex-col pt-[env(safe-area-inset-top)] standalone:h-lvh"
      style={style}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain">
        {children}
      </div>
      <div className="shrink-0 group-data-[keyboard=true]/shell:hidden">{nav}</div>
    </div>
  );
}

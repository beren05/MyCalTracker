"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { ChartNoAxesColumn, House, MessageCircle, UserRound, UtensilsCrossed, type LucideIcon } from "lucide-react";

const ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "בית", icon: House },
  { href: "/add", label: "אוכל", icon: UtensilsCrossed },
  { href: "/coach", label: "צ׳אט", icon: MessageCircle },
  { href: "/progress", label: "התקדמות", icon: ChartNoAxesColumn },
  { href: "/settings", label: "פרופיל", icon: UserRound },
];

function activeIndex(pathname: string | null) {
  if (pathname == null) return -1;
  return ITEMS.findIndex(({ href }) => (href === "/" ? pathname === "/" : pathname.startsWith(href)));
}

/** Reads the URL, so it must render inside <Suspense>; see `BottomNavShell`. */
export function BottomNav() {
  useWarmTabs();
  return <NavBar pathname={usePathname()} />;
}

/**
 * Keeps every tab fully prefetched (data included; partialPrefetching is off),
 * so tapping a tab shows real content at once. Next.js calls onInvalidate when
 * a prefetch goes stale (after a save, or when its cache time runs out); we
 * prefetch again right away, so the next tap is fresh as well as instant.
 * Prefetching only runs in production builds.
 */
function useWarmTabs() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    const warm = (href: string) => {
      if (cancelled) return;
      // kind "full" = include dynamic data. PrefetchKind is an enum in an internal
      // Next.js module, so pass its string value with a cast instead of importing it.
      router.prefetch(href, {
        kind: "full",
        onInvalidate: () => warm(href),
      } as unknown as Parameters<typeof router.prefetch>[1]);
    };
    for (const { href } of ITEMS) warm(href);
    return () => {
      cancelled = true;
    };
  }, [router]);
}

/** Static fallback rendered into the prerendered shell (no active tab). */
export function BottomNavShell() {
  return <NavBar pathname={null} />;
}

function NavBar({ pathname }: { pathname: string | null }) {
  // The pill jumps to a tapped tab at once, before the next page has loaded;
  // once the URL changes it follows the real route again.
  const [tapped, setTapped] = useState<{ index: number; from: string | null } | null>(null);
  const current = activeIndex(pathname);
  const active = tapped && tapped.from === pathname ? tapped.index : current;

  return (
    // Static flex child of the app shell (not position:fixed) and a solid
    // background (no backdrop-blur, which repaints/jitters on iOS while scrolling).
    <nav
      aria-label="ניווט ראשי"
      className="relative z-20 shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="relative mx-auto flex max-w-md px-2">
        {/* Sliding pill behind the active icon. One slot = 1/5 of the row; in RTL
            slot 0 is on the right, so later slots move it left. */}
        <span
          aria-hidden
          className={`pointer-events-none absolute top-2 start-2 flex h-8 justify-center transition-[translate,opacity] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none ${
            active < 0 ? "opacity-0" : "opacity-100"
          }`}
          style={
            {
              width: "calc((100% - 1rem) / 5)",
              translate: `calc(${Math.max(active, 0)} * -100%) 0`,
            } as CSSProperties
          }
        >
          <span className="h-8 w-14 rounded-full bg-accent/12" />
        </span>

        {ITEMS.map(({ href, label, icon: Icon }, i) => {
          const isActive = i === active;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                prefetch
                aria-current={i === current ? "page" : undefined}
                onClick={() => setTapped({ index: i, from: pathname })}
                className="relative flex min-h-14 flex-col items-center gap-1 pt-2 pb-1.5 text-[11px]"
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center transition-colors duration-200 ${
                    isActive ? "text-accent" : "text-muted"
                  }`}
                >
                  <Icon size={22} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                </span>
                <span className={isActive ? "font-semibold text-foreground" : "text-muted"}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

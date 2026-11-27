"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "היום", icon: HomeIcon },
  { href: "/progress", label: "התקדמות", icon: ChartIcon },
  { href: "/add", label: "הוספה", icon: PlusIcon },
  { href: "/coach", label: "מאמן", icon: ChatIcon },
  { href: "/settings", label: "הגדרות", icon: GearIcon },
];

function activeIndex(pathname: string | null) {
  if (pathname == null) return -1;
  return ITEMS.findIndex(({ href }) => (href === "/" ? pathname === "/" : pathname.startsWith(href)));
}

/** Reads the URL, so it must render inside <Suspense>; see `BottomNavShell`. */
export function BottomNav() {
  return <NavBar pathname={usePathname()} />;
}

/** Static fallback rendered into the prerendered shell (no active tab). */
export function BottomNavShell() {
  return <NavBar pathname={null} />;
}

function NavBar({ pathname }: { pathname: string | null }) {
  // The bubble jumps to a tapped tab at once, before the next page has loaded;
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
        {/* Sliding bubble behind the active tab's icon. One slot = 1/5 of the row;
            in RTL slot 0 is on the right, so later slots move it left. */}
        <span
          aria-hidden
          className={`pointer-events-none absolute top-1.5 start-2 flex h-8 justify-center transition-[translate,opacity] duration-300 ease-[var(--ease-out)] motion-reduce:transition-none ${
            active < 0 ? "opacity-0" : "opacity-100"
          }`}
          style={
            {
              width: "calc((100% - 1rem) / 5)",
              translate: `calc(${Math.max(active, 0)} * -100%) 0`,
            } as CSSProperties
          }
        >
          <span className="h-8 w-14 rounded-full bg-accent" />
        </span>

        {ITEMS.map(({ href, label, icon: Icon }, i) => {
          const isActive = i === active;
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={i === current ? "page" : undefined}
                onClick={() => setTapped({ index: i, from: pathname })}
                className="relative flex min-h-14 flex-col items-center gap-1 pt-1.5 pb-1.5 text-[11px]"
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center transition-colors duration-200 ${
                    isActive ? "text-accent-foreground" : "text-muted"
                  }`}
                >
                  <Icon />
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

const iconProps = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function HomeIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}
function PlusIcon() {
  return (
    <svg {...iconProps} strokeWidth={2.5}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}
function GearIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}

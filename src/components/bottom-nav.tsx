"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentType } from "react";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "היום", icon: HomeIcon },
  { href: "/progress", label: "התקדמות", icon: ChartIcon },
  { href: "/add", label: "הוספה", icon: PlusIcon, primary: true },
  { href: "/coach", label: "מאמן", icon: ChatIcon },
  { href: "/settings", label: "הגדרות", icon: GearIcon },
];

/** Reads the URL, so it must render inside <Suspense>; see `BottomNavShell`. */
export function BottomNav() {
  return <NavBar pathname={usePathname()} />;
}

/** Static fallback rendered into the prerendered shell (no active tab). */
export function BottomNavShell() {
  return <NavBar pathname={null} />;
}

function NavBar({ pathname }: { pathname: string | null }) {
  return (
    // Static flex child of the app shell (not position:fixed) and a solid
    // background (no backdrop-blur, which repaints/jitters on iOS while scrolling).
    <nav className="relative z-20 shrink-0 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-md items-end justify-around px-2">
        {ITEMS.map(({ href, label, icon: Icon, primary }) => {
          const active =
            pathname != null && (href === "/" ? pathname === "/" : pathname.startsWith(href));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center gap-0.5 py-2 text-[11px] ${
                  active ? "font-semibold text-foreground" : "text-muted"
                }`}
              >
                <NavItem icon={Icon} label={label} primary={primary} />
                {!primary && (
                  <span
                    aria-hidden
                    className={`h-1 w-1 rounded-full bg-foreground transition-[transform,opacity] duration-300 ${active ? "scale-100 opacity-100" : "scale-0 opacity-0"}`}
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Lights up the tapped tab immediately, before the next page has loaded. */
function NavItem({
  icon: Icon,
  label,
  primary,
}: {
  icon: ComponentType;
  label: string;
  primary?: boolean;
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      {primary ? (
        <span
          className={`-mt-5 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg transition-transform ${pending ? "scale-90" : ""}`}
        >
          <Icon />
        </span>
      ) : (
        <span className={`transition-transform duration-200 ${pending ? "scale-90 text-foreground" : ""}`}>
          <Icon />
        </span>
      )}
      <span className={pending ? "text-foreground" : undefined}>{label}</span>
    </>
  );
}

const iconProps = {
  width: 24,
  height: 24,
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

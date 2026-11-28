import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { BottomNav, BottomNavShell } from "@/components/bottom-nav";
import { NavProgress } from "@/components/nav-progress";
import { PendingEntriesProvider } from "@/components/pending-entries";
import { RefreshOnFocus } from "@/components/refresh-on-focus";
import { ToastProvider } from "@/components/toast";
import { WelcomeToast } from "@/components/welcome-toast";

/**
 * App shell: the frame is pinned to the visible viewport and only the content
 * area scrolls, so iOS rubber-banding, content height changes and the on-screen
 * keyboard never move the nav or push the page up (see AppShell).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      {/* Optimistic diary: unsaved adds/edits/deletes, shared across pages. */}
      <PendingEntriesProvider>
      <Suspense>
        <NavProgress />
      </Suspense>
      <RefreshOnFocus />
      <WelcomeToast />
      <AppShell
        nav={
          <Suspense fallback={<BottomNavShell />}>
            <BottomNav />
          </Suspense>
        }
      >
        {children}
      </AppShell>
      </PendingEntriesProvider>
    </ToastProvider>
  );
}

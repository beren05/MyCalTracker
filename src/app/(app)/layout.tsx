import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { BottomNav, BottomNavShell } from "@/components/bottom-nav";
import { NavProgress } from "@/components/nav-progress";
import { RefreshOnFocus } from "@/components/refresh-on-focus";
import { ToastProvider } from "@/components/toast";

/**
 * App shell: the frame is pinned to the visible viewport and only the content
 * area scrolls, so iOS rubber-banding, content height changes and the on-screen
 * keyboard never move the nav or push the page up (see AppShell).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <Suspense>
        <NavProgress />
      </Suspense>
      <RefreshOnFocus />
      <AppShell
        nav={
          <Suspense fallback={<BottomNavShell />}>
            <BottomNav />
          </Suspense>
        }
      >
        {children}
      </AppShell>
    </ToastProvider>
  );
}

import { Suspense } from "react";
import { BottomNav, BottomNavShell } from "@/components/bottom-nav";
import { NavProgress } from "@/components/nav-progress";
import { ToastProvider } from "@/components/toast";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <Suspense>
        <NavProgress />
      </Suspense>
      <div className="flex flex-1 flex-col pb-24">{children}</div>
      <Suspense fallback={<BottomNavShell />}>
        <BottomNav />
      </Suspense>
    </ToastProvider>
  );
}

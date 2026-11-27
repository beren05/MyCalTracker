"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Toast = { id: number; text: string; tone: "ok" | "error"; leaving?: boolean };

const ToastContext = createContext<(text: string, tone?: Toast["tone"]) => void>(() => {});

/** Lives in the app layout, so toasts survive navigations (e.g. "saved" after returning home). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const show = useCallback((text: string, tone: Toast["tone"] = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x))), 2200);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2500);
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-50 flex flex-col items-center gap-2 px-4"
        style={{ top: "calc(env(safe-area-inset-top) + 12px)" }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium shadow-lg backdrop-blur ${
              t.tone === "ok"
                ? "border-accent/30 bg-surface/95 text-foreground"
                : "border-danger/40 bg-surface/95 text-danger"
            }`}
            style={{
              animation: t.leaving
                ? "toast-out 280ms ease-in both"
                : "toast-in 420ms var(--ease-spring) both",
            }}
          >
            <span
              className={`pop flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                t.tone === "ok" ? "bg-accent text-accent-foreground" : "bg-danger text-white"
              }`}
            >
              {t.tone === "ok" ? "✓" : "!"}
            </span>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; text: string; tone: "ok" | "error"; action?: ToastAction; leaving?: boolean };
type Show = (text: string, tone?: Toast["tone"], action?: ToastAction) => void;

const ToastContext = createContext<Show>(() => {});

/**
 * Lives in the app layout, so toasts survive navigations (e.g. "saved" after
 * returning home). A toast may carry one action ("ביטול", "לנסות שוב"); those
 * stay up longer and accept taps.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>[]>());

  const dismiss = useCallback((id: number) => {
    timers.current.get(id)?.forEach(clearTimeout);
    timers.current.delete(id);
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 300);
  }, []);

  const show = useCallback<Show>(
    (text, tone = "ok", action) => {
      const id = Date.now() + Math.random();
      const life = action ? 4500 : tone === "error" ? 3500 : 2200;
      setToasts((t) => [...t.slice(-2), { id, text, tone, action }]);
      timers.current.set(id, [setTimeout(() => dismiss(id), life)]);
    },
    [dismiss],
  );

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
            role={t.tone === "error" ? "alert" : undefined}
            className={`${t.leaving ? "toast-out" : "toast-in"} flex items-center gap-2 rounded-full border py-1.5 ps-3 text-sm font-medium shadow-lg backdrop-blur ${
              t.action ? "pointer-events-auto pe-1.5" : "pe-4"
            } ${t.tone === "ok" ? "border-border bg-surface/95 text-foreground" : "border-danger/40 bg-surface/95 text-danger"}`}
          >
            <span
              aria-hidden
              className={`pop flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs ${
                t.tone === "ok" ? "bg-ok text-background" : "bg-danger text-background"
              }`}
            >
              {t.tone === "ok" ? "✓" : "!"}
            </span>
            <span className="py-1">{t.text}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.onClick();
                  dismiss(t.id);
                }}
                className="min-h-9 rounded-full bg-surface-2 px-3 font-semibold text-foreground"
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

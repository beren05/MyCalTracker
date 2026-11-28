import { Suspense, type CSSProperties, type ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3 outline-none focus:border-accent";
export const buttonClass =
  "h-12 rounded-full bg-accent px-5 font-semibold text-accent-foreground disabled:opacity-50";
export const secondaryButtonClass =
  "h-11 rounded-full border border-border bg-surface px-5 font-medium disabled:opacity-50";

/** `flush`: no bottom padding (pages with their own docked bottom bar, like the chat). */
export function Page({ children, flush = false }: { children: ReactNode; flush?: boolean }) {
  return (
    <main className={`mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-4 ${flush ? "pb-0" : "pb-8"}`}>
      {children}
    </main>
  );
}

/** A surface card that rises in; pass `i` to stagger cards in a list. */
export function Card({
  children,
  className = "",
  i = 0,
}: {
  children: ReactNode;
  className?: string;
  i?: number;
}) {
  return (
    <section
      className={`rise rounded-2xl border border-border bg-surface p-4 ${className}`}
      style={{ "--i": i } as CSSProperties}
    >
      {children}
    </section>
  );
}

export function Skeleton({ className = "h-24" }: { className?: string }) {
  return <div className={`skeleton rounded-2xl ${className}`} />;
}

/**
 * <Suspense> with a shimmering skeleton. The content's cards animate in on
 * their own (CSS `.rise`), which works in every browser including iOS Safari.
 */
export function Reveal({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <Suspense fallback={<div className="fade-in flex flex-col gap-4">{fallback}</div>}>
      {children}
    </Suspense>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-muted">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function FormStatus({
  state,
}: {
  state: { error?: string; message?: string } | undefined;
}) {
  if (state?.error) return <p className="pop text-sm text-danger">{state.error}</p>;
  if (state?.message) return <p className="pop text-sm text-ok">✓ {state.message}</p>;
  return null;
}

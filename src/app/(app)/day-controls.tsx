"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/toast";
import { WeightForm } from "@/components/weight-form";

/** Calendar button over a native date input: jump to any past day. */
export function DayPicker({ date, today }: { date: string; today: string }) {
  const router = useRouter();
  return (
    <label className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface">
      <span className="sr-only">בחירת יום</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3.5" y="5" width="17" height="15" rx="3" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <input
        type="date"
        value={date}
        max={today}
        onChange={(e) => {
          const v = e.target.value;
          if (v) router.push(v === today ? "/" : `/?d=${v}`);
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </label>
  );
}

/** The day's weight as a small header button; tapping it opens the weigh-in form. */
export function WeightChip({
  date,
  isToday,
  weight,
}: {
  date: string;
  isToday: boolean;
  weight: number | null;
}) {
  const [open, setOpen] = useState(false);
  // Shown at once on save; null = follow the server value again (e.g. after an error).
  const [optimistic, setOptimistic] = useState<number | null>(null);
  const toast = useToast();
  const shownWeight = optimistic ?? weight;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={shownWeight != null ? `משקל ${shownWeight} ק"ג, עדכון` : "הוספת משקל"}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3" y="4" width="18" height="16" rx="4" />
          <path d="M9 9.5a3 3 0 0 1 6 0M12 9.5l1.2-1.6" />
        </svg>
        {shownWeight != null ? (
          <>
            <span className="font-num text-[15px] font-semibold tabular-nums">{shownWeight}</span>
            <span className="text-xs text-muted">ק״ג</span>
          </>
        ) : (
          <span className="text-sm text-muted">משקל</span>
        )}
      </button>
      {open && (
        <div className="pop absolute end-0 top-full z-30 mt-2 w-72 rounded-2xl border border-border bg-surface p-3 shadow-xl">
          <p className="mb-2 text-sm font-semibold">{isToday ? "משקל היום" : "משקל ביום זה"}</p>
          <WeightForm
            date={date}
            isToday={isToday}
            defaultWeight={shownWeight}
            onOptimistic={(kg) => {
              setOptimistic(kg);
              if (kg != null) setOpen(false);
              else toast("לא הצלחנו לשמור את המשקל. נסו שוב.", "error");
            }}
          />
        </div>
      )}
    </div>
  );
}

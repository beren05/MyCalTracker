"use client";

import { Droplet, Minus, Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { setWater } from "@/app/actions";
import { useToast } from "@/components/toast";

const GOAL = 8; // glasses of 250 ml
const ML = 250;
const DEBOUNCE_MS = 450;

/**
 * Water for the day. Taps update instantly; only the final count is sent, after
 * a short pause (so rapid taps can't race each other). A failed save rolls back
 * to the last confirmed count and offers a retry.
 */
export function WaterTracker({
  date,
  glasses,
  available,
}: {
  date: string;
  glasses: number;
  available: boolean;
}) {
  const reduce = useReducedMotion();
  const toast = useToast();
  const [shown, setShown] = useState(glasses);
  const confirmed = useRef(glasses);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  function commit(value: number) {
    const mine = ++seq.current;
    void setWater(date, value)
      .catch(() => ({ error: "אין חיבור כרגע. השתייה לא נשמרה." }))
      .then((result) => {
        if (mine !== seq.current) return; // a newer change is on its way
        if (result?.error) {
          setShown(confirmed.current);
          toast(result.error, "error", {
            label: "לנסות שוב",
            onClick: () => {
              setShown(value);
              commit(value);
            },
          });
        } else {
          confirmed.current = value;
        }
      });
  }

  function change(next: number) {
    const value = Math.max(0, Math.min(30, next));
    setShown(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(value), DEBOUNCE_MS);
  }

  const liters = (shown * ML) / 1000;

  return (
    <section aria-labelledby="water-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between">
        <h2 id="water-title" className="font-display text-lg font-medium">
          מעקב שתייה
        </h2>
        <p className="text-sm text-muted" aria-live="polite">
          <span className="font-num tabular-nums text-foreground">{liters.toLocaleString("he-IL", { maximumFractionDigits: 2 })}</span>{" "}
          ליטר · <span className="font-num tabular-nums">{shown}</span> מתוך {GOAL} כוסות
        </p>
      </div>

      {!available ? (
        <p className="rounded-2xl border border-dashed border-border p-3 text-sm text-muted">
          מעקב השתייה יופעל אחרי עדכון מסד הנתונים (migration 0004).
        </p>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => change(shown - 1)}
            disabled={shown === 0}
            aria-label="הסרת כוס"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted disabled:opacity-40"
          >
            <Minus size={18} aria-hidden />
          </button>
          <ol className="grid flex-1 grid-cols-8 gap-1.5" aria-label="כוסות מים">
            {Array.from({ length: GOAL }, (_, i) => {
              const full = i < shown;
              return (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => change(full && i === shown - 1 ? i : i + 1)}
                    aria-pressed={full}
                    aria-label={full ? `כוס ${i + 1}, מלאה` : `כוס ${i + 1}, ריקה`}
                    className="relative flex h-11 w-full items-end overflow-hidden rounded-xl border border-border bg-surface"
                  >
                    <motion.span
                      aria-hidden
                      className="block w-full bg-accent/80"
                      initial={false}
                      animate={{ height: full ? "78%" : "0%" }}
                      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 260, damping: 28 }}
                    />
                  </button>
                </li>
              );
            })}
          </ol>
          <button
            type="button"
            onClick={() => change(shown + 1)}
            aria-label="הוספת כוס"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
          >
            <Plus size={18} aria-hidden />
          </button>
        </div>
      )}
      {available && shown >= GOAL && (
        <p className="flex items-center gap-1.5 text-sm text-accent">
          <Droplet size={16} aria-hidden /> הגעת ל-2 ליטר היום. יפה.
        </p>
      )}
    </section>
  );
}

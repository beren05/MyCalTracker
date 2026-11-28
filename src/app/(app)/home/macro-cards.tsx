"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

export type MacroInfo = {
  key: "protein" | "carbs" | "fat";
  label: string;
  grams: number;
  goal: number | null;
  /** kcal per gram: 4 / 4 / 9 */
  kcalPerGram: number;
  color: string;
  /** Foods that contributed most today, largest first. */
  top: { name: string; grams: number }[];
  note: string;
};

/** Protein / carbs / fat. Tap one to see where it came from today. */
export function MacroCards({ macros, calories }: { macros: MacroInfo[]; calories: number }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<MacroInfo["key"] | null>(null);
  const current = macros.find((m) => m.key === open);

  return (
    <section aria-label="אבות מזון" className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        {macros.map((m) => {
          const pct = m.goal ? Math.min(m.grams / m.goal, 1) : 0;
          const selected = open === m.key;
          return (
            <button
              key={m.key}
              type="button"
              aria-expanded={selected}
              aria-controls="macro-detail"
              onClick={() => setOpen(selected ? null : m.key)}
              className={`flex min-w-0 flex-col gap-2 rounded-2xl border p-3 text-start transition-colors duration-200 ${
                selected ? "border-accent bg-surface" : "border-border bg-surface"
              }`}
            >
              <span className="text-sm text-muted">{m.label}</span>
              {/* Value and goal on separate lines so narrow screens never overflow. */}
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-display text-xl leading-none font-semibold tabular-nums">
                  {Math.round(m.grams)}
                  <span className="text-sm font-normal text-muted"> ג׳</span>
                </span>
                {m.goal != null && (
                  <span className="truncate text-xs text-muted">
                    מתוך <span className="font-num tabular-nums">{m.goal}</span>
                  </span>
                )}
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                <motion.span
                  className="block h-full rounded-full"
                  style={{ background: m.color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${pct * 100}%` }}
                  transition={reduce ? { duration: 0 } : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                />
              </span>
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {current && (
          <motion.div
            id="macro-detail"
            key={current.key}
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
              <p className="text-[15px] leading-relaxed">
                {current.label}:{" "}
                <span className="font-num font-semibold tabular-nums">{Math.round(current.grams)} ג׳</span>
                {calories > 0 && (
                  <>
                    , כ-
                    <span className="font-num tabular-nums">
                      {Math.round(((current.grams * current.kcalPerGram) / calories) * 100)}%
                    </span>{" "}
                    מהקלוריות של היום
                  </>
                )}
                .
              </p>
              {current.top.length > 0 ? (
                <ul className="flex flex-col gap-1.5" aria-label={`מקורות ה${current.label} היום`}>
                  {current.top.map((t) => {
                    const share = current.grams ? t.grams / current.grams : 0;
                    return (
                      <li key={t.name} className="flex items-center gap-3 text-sm">
                        <span className="min-w-0 flex-1 truncate">{t.name}</span>
                        <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                          <span className="block h-full rounded-full" style={{ width: `${share * 100}%`, background: current.color }} />
                        </span>
                        <span className="font-num w-12 shrink-0 text-end tabular-nums text-muted">{Math.round(t.grams)} ג׳</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-muted">עוד לא נרשם היום מזון עם {current.label}.</p>
              )}
              <p className="text-sm leading-relaxed text-muted">{current.note}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

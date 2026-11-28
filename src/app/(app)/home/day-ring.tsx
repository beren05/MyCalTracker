"use client";

import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { useEffect, useState } from "react";

type View = "left" | "eaten" | "split";
const ORDER: View[] = ["left", "eaten", "split"];

const SIZE = 208;
const STROKE = 14;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

/** A number that eases to its new value (instant under reduced motion). */
function AnimatedNumber({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => Math.round(v).toLocaleString("he-IL"));
  useEffect(() => {
    if (reduce) {
      mv.set(value);
      return;
    }
    const controls = animate(mv, value, { duration: 0.7, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [value, reduce, mv]);
  return <motion.span>{text}</motion.span>;
}

/**
 * The day at a glance. Tap to switch between what's left (against a flexible
 * range, not a pass/fail line), what was eaten, and where the calories came from.
 */
export function DayRing({
  eaten,
  goal,
  protein,
  carbs,
  fat,
}: {
  eaten: number;
  goal: number | null;
  protein: number;
  carbs: number;
  fat: number;
}) {
  const reduce = useReducedMotion();
  const [view, setView] = useState<View>(goal ? "left" : "eaten");
  const next = () => setView((v) => ORDER[(ORDER.indexOf(v) + 1) % ORDER.length]);

  const low = goal ? Math.round((goal * 0.9) / 10) * 10 : null;
  const high = goal ? Math.round((goal * 1.1) / 10) * 10 : null;
  const pct = goal ? Math.min(eaten / goal, 1) : 0;
  const over = high != null && eaten > high;

  // Calorie share per macro (4/4/9 kcal per gram).
  const pk = protein * 4, ck = carbs * 4, fk = fat * 9;
  const macroTotal = pk + ck + fk;
  const segs = macroTotal
    ? [
        { key: "protein", label: "חלבון", share: pk / macroTotal, color: "var(--pro)" },
        { key: "carbs", label: "פחמימות", share: ck / macroTotal, color: "var(--carb)" },
        { key: "fat", label: "שומן", share: fk / macroTotal, color: "var(--fat)" },
      ]
    : [];

  const transition = reduce ? { duration: 0 } : { duration: 0.8, ease: [0.22, 1, 0.36, 1] as const };

  let big: number;
  let caption: string;
  if (view === "left" && goal) {
    big = Math.abs(Math.round(goal - eaten));
    caption = eaten > goal ? "קק״ל מעל היעד" : "קק״ל נשארו להיום";
  } else if (view === "split" && macroTotal) {
    big = Math.round(eaten);
    caption = "קק״ל, לפי מקור";
  } else {
    big = Math.round(eaten);
    caption = "קק״ל נאכלו היום";
  }

  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-3">
      <button
        type="button"
        onClick={next}
        aria-label={`${big.toLocaleString("he-IL")} ${caption}. הקשה מחליפה תצוגה`}
        className="relative rounded-full focus-visible:outline-offset-4"
        style={{ width: SIZE, height: SIZE }}
      >
        <svg width={SIZE} height={SIZE} className="-rotate-90" aria-hidden>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke="var(--surface-2)" strokeWidth={STROKE} />
          {view === "split" && macroTotal
            ? segs.map((s) => {
                const len = s.share * C;
                const el = (
                  <motion.circle
                    key={s.key}
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={R}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={STROKE}
                    initial={{ strokeDasharray: `0 ${C}` }}
                    animate={{ strokeDasharray: `${Math.max(len - 3, 0)} ${C}` }}
                    transition={transition}
                    style={{ strokeDashoffset: -offset }}
                  />
                );
                offset += len;
                return el;
              })
            : goal != null && (
                <motion.circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={over ? "var(--danger)" : "var(--accent)"}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  initial={{ strokeDasharray: `0 ${C}` }}
                  animate={{ strokeDasharray: `${pct * C} ${C}` }}
                  transition={transition}
                />
              )}
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1">
          <span className="font-display text-[44px] leading-none font-semibold tracking-tight tabular-nums">
            <AnimatedNumber value={big} />
          </span>
          <span className="text-sm text-muted">{caption}</span>
        </span>
      </button>

      {view === "split" && macroTotal ? (
        <ul className="flex gap-4 text-sm" aria-label="חלוקת הקלוריות">
          {segs.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label} <span className="font-num tabular-nums text-muted">{Math.round(s.share * 100)}%</span>
            </li>
          ))}
        </ul>
      ) : low != null && high != null ? (
        <p className="text-center text-sm text-muted">
          טווח מומלץ להיום <span className="font-num tabular-nums">{low.toLocaleString("he-IL")}–{high.toLocaleString("he-IL")}</span> קק״ל
        </p>
      ) : (
        <p className="text-center text-sm text-muted">אפשר להגדיר יעד בפרופיל, אם מתאים לך</p>
      )}
    </div>
  );
}

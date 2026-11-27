import Link from "next/link";
import type React from "react";
import { round } from "@/lib/nutrition";
import { CountUp } from "./count-up";

type Tone = "cal" | "pro";

const TONE = {
  cal: { dot: "bg-cal", bar: "bg-cal" },
  pro: { dot: "bg-pro", bar: "bg-pro" },
} as const;

/**
 * One of the two headline numbers on the home screen: how much is left to the
 * goal. Calories turn red past the goal; protein turns green once reached.
 */
export function GoalCard({
  tone,
  label,
  eaten,
  goal,
  unit,
  i = 0,
}: {
  tone: Tone;
  label: string;
  eaten: number;
  goal: number | null;
  unit?: string;
  i?: number;
}) {
  const t = TONE[tone];
  const left = goal != null ? round(goal - eaten) : null;
  const pct = goal ? Math.min(eaten / goal, 1) : 0;
  const reached = left != null && left <= 0;
  const over = tone === "cal" && left != null && left < 0;
  const done = tone === "pro" && reached;

  let caption: React.ReactNode;
  if (goal == null) caption = "נאכל היום";
  else if (over) caption = "מעל היעד";
  else if (done) caption = <>הגעת ליעד <span className="font-num">{goal.toLocaleString("he-IL")}</span></>;
  else caption = <>{tone === "cal" ? "נשארו" : "חסרים"} מתוך <span className="font-num">{goal.toLocaleString("he-IL")}</span></>;

  const shown = goal == null || done ? round(eaten) : Math.abs(left!);

  return (
    <div
      className="rise flex min-w-0 flex-col gap-1.5 rounded-3xl border border-border bg-surface p-4"
      style={{ "--i": i } as React.CSSProperties}
    >
      <div className="flex items-center gap-1.5 text-[13px] text-muted">
        <span aria-hidden className={`h-2 w-2 rounded-full ${t.dot}`} />
        {label}
      </div>
      <p className={`font-num text-[40px] leading-none font-bold tabular-nums ${over ? "text-danger" : ""}`}>
        <CountUp value={shown} />
        {unit && <span className="text-lg font-medium"> {unit}</span>}
      </p>
      <p className={`text-[13px] ${over ? "text-danger" : done ? "text-ok" : "text-muted"}`}>{caption}</p>
      {goal != null ? (
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
          <div
            className={`grow-x h-full rounded-full ${over ? "bg-danger" : done ? "bg-ok" : t.bar}`}
            style={{ width: `${pct * 100}%` }}
          />
        </div>
      ) : (
        <Link href="/settings" className="mt-1 text-[13px] underline underline-offset-2">
          הגדרת יעד
        </Link>
      )}
    </div>
  );
}

/** Secondary macros: one quiet line of small bars. */
export function MiniMacro({ label, value, goal }: { label: string; value: number; goal: number | null }) {
  const pct = goal ? Math.min(value / goal, 1) : 0;
  const over = goal != null && value > goal * 1.1;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-baseline justify-between gap-1 text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-num tabular-nums">
          {round(value)}
          {goal != null && <span className="text-muted">/{goal}</span>}
        </span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface-2">
        <div
          className={`grow-x h-full rounded-full ${over ? "bg-danger" : "bg-muted"}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>
    </div>
  );
}

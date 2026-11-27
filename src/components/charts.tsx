"use client";

import { useState } from "react";
import { formatDayShort } from "@/lib/dates";

type Point = { date: string; value: number | null };

const H = 160;
const PAD = { top: 12, bottom: 22, side: 4 };

function niceMax(v: number) {
  if (v <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Labels for roughly 4–6 evenly spaced x-axis ticks. */
function tickIndexes(n: number) {
  const every = Math.max(1, Math.ceil(n / 5));
  return new Set(Array.from({ length: n }, (_, i) => i).filter((i) => (n - 1 - i) % every === 0));
}

function Tooltip({ text }: { text: string }) {
  return (
    <div className="pop pointer-events-none absolute -top-1 left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg border border-border bg-surface px-2 py-1 text-xs shadow">
      {text}
    </div>
  );
}

/** Daily bars with an optional goal reference line. Single series, so no legend. */
export function DailyBars({
  points,
  goal,
  unit,
  color = "var(--foreground)",
}: {
  points: Point[];
  goal: number | null;
  unit: string;
  /** Bar colour: the series' data colour (calories amber, protein blue). */
  color?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(goal ?? 0, ...points.map((p) => p.value ?? 0)) * 1.05);
  const W = 100; // percentage-based x
  const slot = W / points.length;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH * (1 - v / max);
  const ticks = tickIndexes(points.length);

  return (
    <div className="relative" style={{ height: H }} onMouseLeave={() => setActive(null)}>
      <svg width="100%" height={H} className="overflow-visible" aria-hidden>
        {/* recessive gridline at max and baseline */}
        <line x1="0" x2="100%" y1={y(max)} y2={y(max)} stroke="var(--border)" strokeWidth={1} />
        <line x1="0" x2="100%" y1={y(0)} y2={y(0)} stroke="var(--border)" strokeWidth={1} />
        {points.map((p, i) => {
          if (!p.value) return null;
          const h = Math.max(2, plotH * (p.value / max));
          return (
            <rect
              key={p.date}
              // RTL: newest day on the left edge reads naturally as "now"
              x={`${W - (i + 1) * slot + slot * 0.18}%`}
              width={`${slot * 0.64}%`}
              y={y(p.value)}
              height={h}
              rx={Math.min(4, (slot * 0.64 * 3) / 2)}
              fill={color}
              opacity={active == null || active === i ? 1 : 0.45}
              style={{
                transformBox: "fill-box",
                transformOrigin: "bottom",
                animation: `grow-y 650ms var(--ease-out) ${Math.min(i, 30) * 18}ms both`,
                transition: "opacity 150ms",
              }}
            />
          );
        })}
        {goal != null && (
          <line
            x1="0"
            x2="100%"
            y1={y(goal)}
            y2={y(goal)}
            stroke="var(--foreground)"
            strokeOpacity={0.5}
            strokeDasharray="4 4"
            strokeWidth={1.5}
          />
        )}
        {points.map((p, i) =>
          ticks.has(i) ? (
            <text
              key={p.date}
              x={`${W - (i + 0.5) * slot}%`}
              y={H - 6}
              textAnchor="middle"
              fontSize={10}
              fill="var(--muted)"
            >
              {formatDayShort(p.date)}
            </text>
          ) : null,
        )}
      </svg>
      {/* hit targets wider than the marks */}
      <div className="absolute inset-0 flex flex-row-reverse" style={{ bottom: PAD.bottom }}>
        {points.map((p, i) => (
          <button
            key={p.date}
            type="button"
            className="relative h-full flex-1"
            onMouseEnter={() => setActive(i)}
            onClick={() => setActive(active === i ? null : i)}
            aria-label={`${formatDayShort(p.date)}: ${p.value == null ? "אין נתונים" : `${Math.round(p.value)} ${unit}`}`}
          >
            {active === i && (
              <Tooltip
                text={`${formatDayShort(p.date)} · ${p.value ? `${Math.round(p.value).toLocaleString("he-IL")} ${unit}` : "אין נתונים"}`}
              />
            )}
          </button>
        ))}
      </div>
      {goal != null && (
        <span
          className="absolute end-0 bg-surface ps-1 text-[10px] text-muted"
          style={{ top: y(goal) - 7 }}
        >
          יעד {goal.toLocaleString("he-IL")}
        </span>
      )}
    </div>
  );
}

/** Weight trend: 2px line + markers, y-axis fit to the data range. */
export function WeightLine({ points }: { points: Point[] }) {
  const [active, setActive] = useState<number | null>(null);
  const withValue = points
    .map((p, i) => ({ ...p, i }))
    .filter((p): p is { date: string; value: number; i: number } => p.value != null);
  if (withValue.length === 0) {
    return <p className="py-6 text-center text-sm text-muted">אין עדיין מדידות משקל בטווח הזה.</p>;
  }

  const vals = withValue.map((p) => p.value);
  const lo = Math.floor(Math.min(...vals) - 1);
  const hi = Math.ceil(Math.max(...vals) + 1);
  const plotH = H - PAD.top - PAD.bottom;
  const n = points.length;
  // RTL: newest at the left
  const xPct = (i: number) => 100 - ((i + 0.5) / n) * 100;
  const y = (v: number) => PAD.top + plotH * (1 - (v - lo) / (hi - lo));
  const ticks = tickIndexes(n);

  return (
    <div className="relative" style={{ height: H }} onMouseLeave={() => setActive(null)}>
      <svg width="100%" height={H} className="fade-in overflow-visible" aria-hidden>
        <line x1="0" x2="100%" y1={y(hi)} y2={y(hi)} stroke="var(--border)" />
        <line x1="0" x2="100%" y1={y(lo)} y2={y(lo)} stroke="var(--border)" />
        <text x="0" y={y(hi) - 3} fontSize={10} fill="var(--muted)" textAnchor="start" direction="ltr">
          {hi}
        </text>
        <text x="0" y={y(lo) - 3} fontSize={10} fill="var(--muted)" textAnchor="start" direction="ltr">
          {lo}
        </text>
        {withValue.slice(1).map((p, k) => {
          const prev = withValue[k];
          return (
            <line
              key={p.date}
              x1={`${xPct(prev.i)}%`}
              x2={`${xPct(p.i)}%`}
              y1={y(prev.value)}
              y2={y(p.value)}
              stroke="var(--foreground)"
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
        {withValue.map((p) => (
          <circle
            key={p.date}
            cx={`${xPct(p.i)}%`}
            cy={y(p.value)}
            r={active === p.i ? 6 : 4}
            fill="var(--foreground)"
            stroke="var(--surface)"
            strokeWidth={2}
            style={{ transition: "r 150ms" }}
          />
        ))}
        {points.map((p, i) =>
          ticks.has(i) ? (
            <text key={p.date} x={`${xPct(i)}%`} y={H - 6} textAnchor="middle" fontSize={10} fill="var(--muted)">
              {formatDayShort(p.date)}
            </text>
          ) : null,
        )}
      </svg>
      <div className="absolute inset-0 flex flex-row-reverse" style={{ bottom: PAD.bottom }}>
        {points.map((p, i) => (
          <button
            key={p.date}
            type="button"
            className="relative h-full flex-1"
            onMouseEnter={() => setActive(p.value != null ? i : null)}
            onClick={() => setActive(p.value != null && active !== i ? i : null)}
            aria-label={p.value != null ? `${formatDayShort(p.date)}: ${p.value} ק"ג` : undefined}
            tabIndex={p.value != null ? 0 : -1}
          >
            {active === i && p.value != null && (
              <Tooltip text={`${formatDayShort(p.date)} · ${p.value} ק"ג`} />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

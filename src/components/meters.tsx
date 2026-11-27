import type React from "react";
import { round } from "@/lib/nutrition";
import { CountUp } from "./count-up";

export function CalorieRing({
  eaten,
  goal,
  burned,
}: {
  eaten: number;
  goal: number | null;
  burned: number | null;
}) {
  const size = 168;
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = goal ? Math.min(eaten / goal, 1) : 0;
  const over = goal != null && eaten > goal;
  const remaining = goal != null ? round(goal - eaten) : null;

  return (
    <div className="flex items-center justify-between gap-4">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} />
          {goal != null && eaten > 0 && (
            <circle
              className="ring-fill"
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={over ? "var(--danger)" : "var(--accent)"}
              strokeWidth={stroke}
              strokeLinecap="round"
              style={{ strokeDasharray: `${pct * c} ${c}` }}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {remaining != null ? (
            <>
              <span className={`text-3xl font-bold tabular-nums ${over ? "text-danger" : ""}`}>
                <CountUp value={Math.abs(remaining)} />
              </span>
              <span className="text-xs text-muted">{over ? 'קק"ל מעל היעד' : 'קק"ל נשארו'}</span>
            </>
          ) : (
            <>
              <span className="text-3xl font-bold tabular-nums">
                <CountUp value={round(eaten)} />
              </span>
              <span className="text-xs text-muted">קק&quot;ל</span>
            </>
          )}
        </div>
      </div>
      <dl className="flex flex-1 flex-col gap-2 text-sm">
        <Row label="יעד" value={goal != null ? goal.toLocaleString("he-IL") : "–"} />
        <Row label="נאכל" value={<CountUp value={round(eaten)} />} />
        {burned != null && <Row label="שריפה בפעילות" value={round(burned).toLocaleString("he-IL")} />}
      </dl>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b border-border pb-1 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}

export function MacroMeter({
  label,
  value,
  goal,
}: {
  label: string;
  value: number;
  goal: number | null;
}) {
  const pct = goal ? Math.min(value / goal, 1) : 0;
  const over = goal != null && value > goal * 1.1;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted">
          <span className="text-foreground">
            <CountUp value={round(value)} duration={700} />
          </span>
          {goal != null ? ` / ${goal}` : ""} ג׳
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-border">
        <div
          className={`grow-x h-full rounded-full ${over ? "bg-danger" : "bg-accent"}`}
          style={{ width: `${pct * 100}%` }}
        />
      </div>
    </div>
  );
}

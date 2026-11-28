import Link from "next/link";
import type { CSSProperties } from "react";
import { Suspense } from "react";
import { Card, Page, Skeleton } from "@/components/ui";
import { DailyBars, WeightLine } from "@/components/charts";
import { getHistory, getWorkouts, loadDay } from "@/lib/data";
import { addDays, formatDayShort } from "@/lib/dates";
import { round } from "@/lib/nutrition";
import { WeightForm } from "@/components/weight-form";

/**
 * Deliberate legacy *full* prefetch (partialPrefetching: false + the bottom nav
 * keeping tabs prefetched), so this page opens with its data. That trips the
 * dev-only "dynamic data during prefetching" insight; `instant = false` opts this
 * route out of that validation only, it doesn't change runtime behavior.
 */
export const instant = false;

const RANGES = [7, 30, 90] as const;

export default function ProgressPage({ searchParams }: PageProps<"/progress">) {
  return (
    <Page>
      <h1 className="text-xl font-bold">התקדמות</h1>
      <Suspense fallback={<><Skeleton className="h-10" /><Skeleton className="h-52" /><Skeleton className="h-52" /></>}>
        <Progress searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Progress({ searchParams }: Pick<PageProps<"/progress">, "searchParams">) {
  const { range } = await searchParams;
  const days = RANGES.find((r) => String(r) === range) ?? 30;
  const {
    today,
    profile,
    data: [history, workouts],
  } = await loadDay(undefined, (today) =>
    Promise.all([getHistory(today, days), getWorkouts(addDays(today, -(days - 1)), today)]),
  );

  // Averages over logged days only, excluding today (still in progress).
  const logged = history.filter((d) => d.entries > 0 && d.date !== today);
  const avg = (k: "calories" | "protein_g") =>
    logged.length ? round(logged.reduce((s, d) => s + d[k], 0) / logged.length) : null;
  const weights = history.filter((d) => d.weight_kg != null);
  const weightChange =
    weights.length >= 2 ? round(weights[weights.length - 1].weight_kg! - weights[0].weight_kg!, 1) : null;
  const goalHits = profile.goal_calories
    ? logged.filter((d) => Math.abs(d.calories - profile.goal_calories!) <= profile.goal_calories! * 0.1).length
    : null;

  return (
    <>
      <div className="grid grid-cols-3 rounded-xl bg-surface p-1 text-sm">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/progress?range=${r}`}
            aria-current={r === days ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-lg transition-[background-color,color] duration-300 ${r === days ? "bg-background font-semibold shadow-sm" : "text-muted"}`}
          >
            {r} ימים
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Tile i={0} label={'ממוצע קק"ל ליום'} value={avg("calories")?.toLocaleString("he-IL")} sub={profile.goal_calories ? `יעד ${profile.goal_calories.toLocaleString("he-IL")}` : undefined} />
        <Tile i={1} label="ממוצע חלבון (ג׳)" value={avg("protein_g")?.toString()} sub={profile.goal_protein_g ? `יעד ${profile.goal_protein_g}` : undefined} />
        <Tile i={2} label="ימים מתועדים" value={`${logged.length}`} sub={goalHits != null ? `${goalHits} בטווח ±10% מהיעד` : undefined} />
        <Tile
          i={3}
          label={'שינוי במשקל (ק"ג)'}
          value={weightChange != null ? `${weightChange > 0 ? "+" : ""}${weightChange}` : undefined}
          sub={weights.length ? `אחרון: ${weights[weights.length - 1].weight_kg}` : undefined}
        />
      </div>

      <Card i={4} key={`cal-${days}`} className="flex flex-col gap-2">
        <h2 className="font-semibold">קלוריות ליום</h2>
        <DailyBars
          points={history.map((d) => ({ date: d.date, value: d.entries ? d.calories : null }))}
          goal={profile.goal_calories}
          unit={'קק"ל'}
          color="var(--cal)"
        />
      </Card>

      <Card i={5} key={`prot-${days}`} className="flex flex-col gap-2">
        <h2 className="font-semibold">חלבון ליום (ג׳)</h2>
        <DailyBars
          points={history.map((d) => ({ date: d.date, value: d.entries ? d.protein_g : null }))}
          goal={profile.goal_protein_g}
          unit="ג׳"
          color="var(--pro)"
        />
      </Card>

      <Card i={6} className="flex flex-col gap-3">
        <h2 className="font-semibold">משקל</h2>
        <WeightLine points={history.map((d) => ({ date: d.date, value: d.weight_kg }))} />
        <WeightForm date={today} isToday defaultWeight={profile.weight_kg} />
      </Card>

      {/* Workouts synced earlier (Hevy / Apple Health linking is paused). */}
      {workouts.length > 0 && (
      <Card i={7} className="flex flex-col gap-2">
        <h2 className="font-semibold">אימונים ({workouts.length})</h2>
        {workouts.map((w) => (
          <div key={w.id} className="flex items-center justify-between border-t border-border pt-2 text-sm">
            <div>
              <p className="font-medium">{w.title}</p>
              <p className="text-xs text-muted">
                {formatDayShort(w.log_date)} · {w.source === "hevy" ? "Hevy" : w.source === "health" ? "Apple Health" : "ידני"}
              </p>
            </div>
            <span className="text-muted">
              {[
                w.duration_min ? `${round(w.duration_min)} דק׳` : null,
                w.volume_kg ? `${w.volume_kg.toLocaleString("he-IL")} ק"ג` : null,
                w.calories ? `${round(w.calories)} קק"ל` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
        ))}
      </Card>
      )}

      <details className="rounded-2xl border border-border bg-surface p-4 text-sm">
        <summary className="font-semibold">טבלת נתונים</summary>
        <table className="mt-3 w-full text-center tabular-nums">
          <thead className="text-xs text-muted">
            <tr>
              <th className="py-1 font-normal">תאריך</th>
              <th className="font-normal">קק&quot;ל</th>
              <th className="font-normal">חלבון</th>
              <th className="font-normal">צעדים</th>
              <th className="font-normal">משקל</th>
            </tr>
          </thead>
          <tbody>
            {[...history].reverse().map((d) => (
              <tr key={d.date} className="border-t border-border">
                <td className="py-1">
                  <Link href={`/?d=${d.date}`} className="underline underline-offset-2">{formatDayShort(d.date)}</Link>
                </td>
                <td>{d.entries ? round(d.calories) : "–"}</td>
                <td>{d.entries ? round(d.protein_g) : "–"}</td>
                <td>{d.steps?.toLocaleString("he-IL") ?? "–"}</td>
                <td>{d.weight_kg ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function Tile({ label, value, sub, i }: { label: string; value?: string; sub?: string; i: number }) {
  return (
    <div className="rise rounded-2xl border border-border bg-surface p-3" style={{ "--i": i } as CSSProperties}>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-num text-2xl font-bold tabular-nums">{value ?? "–"}</p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}

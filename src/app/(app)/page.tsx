import Link from "next/link";
import { Suspense } from "react";
import { Card, Page, Skeleton } from "@/components/ui";
import { CalorieRing, MacroMeter } from "@/components/meters";
import { WeightForm } from "@/components/weight-form";
import { getEntries, getMetrics, getWorkouts, loadDay } from "@/lib/data";
import { addDays, formatDayLong } from "@/lib/dates";
import { MEAL_LABELS, MEALS, round, sumNutrients } from "@/lib/nutrition";
import type { FoodEntry } from "@/lib/types";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Page>
      <Suspense
        fallback={
          <>
            <Skeleton className="h-10" />
            <Skeleton className="h-56" />
            <Skeleton className="h-40" />
          </>
        }
      >
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { d } = await searchParams;
  const {
    date,
    today,
    profile,
    data: [entries, metrics, workouts],
  } = await loadDay(d, (date) =>
    Promise.all([getEntries(date), getMetrics(date), getWorkouts(date, date)]),
  );

  const totals = sumNutrients(entries);
  const isToday = date === today;
  const hasGoals = profile.goal_calories != null;
  const dayQuery = isToday ? "" : `?d=${date}`;

  return (
    <>
      {/* dir="ltr" so previous day sits on the left and next day on the right, like a calendar. */}
      <header dir="ltr" className="fade-in flex items-center justify-between">
        <Link href={`/?d=${addDays(date, -1)}`} className={dayNavClass} aria-label="יום קודם">
          <Chevron direction="left" />
        </Link>
        <div dir="rtl" className="text-center">
          <h1 className="text-xl font-bold">{isToday ? "היום" : formatDayLong(date)}</h1>
          {isToday ? (
            <p className="text-xs text-muted">{formatDayLong(date)}</p>
          ) : (
            <Link href="/" className="text-xs text-accent">
              חזרה להיום
            </Link>
          )}
        </div>
        {isToday ? (
          <span className="h-10 w-10" />
        ) : (
          <Link href={`/?d=${addDays(date, 1)}`} className={dayNavClass} aria-label="יום הבא">
            <Chevron direction="right" />
          </Link>
        )}
      </header>

      <Card key={date} className="flex flex-col gap-4">
        <CalorieRing
          eaten={totals.calories}
          goal={profile.goal_calories}
          burned={metrics?.active_energy_kcal ?? null}
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          <MacroMeter label="חלבון" value={totals.protein_g} goal={profile.goal_protein_g} />
          <MacroMeter label="פחמימות" value={totals.carbs_g} goal={profile.goal_carbs_g} />
          <MacroMeter label="שומן" value={totals.fat_g} goal={profile.goal_fat_g} />
          <MacroMeter label="סיבים" value={totals.fiber_g} goal={profile.goal_fiber_g} />
        </div>
        {!hasGoals && (
          <Link href="/settings" className="text-center text-sm text-accent">
            הגדר/י יעדים יומיים ←
          </Link>
        )}
      </Card>

      <Card key={`weight-${date}`} i={1} className="flex flex-col gap-2 py-3">
        <h2 className="font-semibold">{isToday ? "משקל היום" : "משקל"}</h2>
        <WeightForm
          date={date}
          isToday={isToday}
          defaultWeight={metrics?.weight_kg ?? (isToday ? profile.weight_kg : null)}
        />
      </Card>

      {MEALS.map((meal, i) => (
        <MealCard
          key={`${date}-${meal}`}
          i={i + 2}
          title={MEAL_LABELS[meal]}
          entries={entries.filter((e) => (e.meal ?? "snack") === meal)}
          addHref={`/add?meal=${meal}${isToday ? "" : `&d=${date}`}`}
          back={`/${dayQuery}`}
        />
      ))}

      {(metrics || workouts.length > 0) && (
        <Card i={6} className="flex flex-col gap-3">
          <h2 className="font-semibold">פעילות</h2>
          {metrics && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="צעדים" value={metrics.steps?.toLocaleString("he-IL")} />
              <Stat
                label={'קק"ל פעילות'}
                value={metrics.active_energy_kcal != null ? round(metrics.active_energy_kcal).toLocaleString("he-IL") : undefined}
              />
              <Stat label={'משקל (ק"ג)'} value={metrics.weight_kg?.toString()} />
            </div>
          )}
          {workouts.map((w) => (
            <div key={w.id} className="flex items-center justify-between rounded-xl bg-background px-3 py-2 text-sm">
              <span className="font-medium">{w.title}</span>
              <span className="text-muted">
                {[
                  w.duration_min ? `${round(w.duration_min)} דק׳` : null,
                  w.calories ? `${round(w.calories)} קק"ל` : null,
                  w.volume_kg ? `${w.volume_kg.toLocaleString("he-IL")} ק"ג נפח` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
          ))}
        </Card>
      )}
    </>
  );
}

function MealCard({
  title,
  entries,
  addHref,
  back,
  i,
}: {
  title: string;
  entries: FoodEntry[];
  addHref: string;
  back: string;
  i: number;
}) {
  const kcal = round(sumNutrients(entries).calories);
  return (
    <Card i={i} className="flex flex-col gap-2 py-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">
          {title}
          {entries.length > 0 && (
            <span className="ms-2 text-sm font-normal text-muted">{kcal} קק&quot;ל</span>
          )}
        </h2>
        <Link
          href={addHref}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-accent/15 text-lg text-accent transition-transform hover:scale-110 active:scale-90"
          aria-label={`הוספה ל${title}`}
        >
          +
        </Link>
      </div>
      {entries.map((e) => (
        <Link
          key={e.id}
          href={`/entry/${e.id}?back=${encodeURIComponent(back)}`}
          className="-mx-2 flex items-center justify-between gap-3 rounded-lg border-t border-border px-2 pt-2 transition-colors active:bg-background"
        >
          <div className="min-w-0">
            <p className="truncate">{e.name}</p>
            <p className="truncate text-xs text-muted">
              {e.serving_description ? `${e.serving_description} · ` : ""}ח {round(e.protein_g)} · פ{" "}
              {round(e.carbs_g)} · ש {round(e.fat_g)}
            </p>
          </div>
          <span className="shrink-0 tabular-nums">{round(e.calories)}</span>
        </Link>
      ))}
    </Card>
  );
}

const dayNavClass =
  "flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-sm transition-transform active:scale-90";

function Chevron({ direction }: { direction: "left" | "right" }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={direction === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

function Stat({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-xl bg-background py-2">
      <p className="text-lg font-semibold tabular-nums">{value ?? "–"}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

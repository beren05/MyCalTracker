import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { Page, Skeleton } from "@/components/ui";
import { GoalCard, MiniMacro } from "@/components/meters";
import { getEntries, getHistory, getMetrics, getWorkouts, loadDay, type DaySummary } from "@/lib/data";
import { addDays, dayOfMonth, formatDayLong, formatTime, weekdayLetter } from "@/lib/dates";
import { MEAL_LABELS, MEALS, round, sumNutrients } from "@/lib/nutrition";
import { getTodayInsight, type Insight } from "@/lib/insight";
import type { FoodEntry, Meal, Profile } from "@/lib/types";
import { DayPicker, WeightChip } from "./day-controls";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Page>
      <Suspense
        fallback={
          <>
            <Skeleton className="h-12" />
            <Skeleton className="h-16" />
            <div className="grid grid-cols-2 gap-2.5">
              <Skeleton className="h-36" />
              <Skeleton className="h-36" />
            </div>
            <Skeleton className="h-14 rounded-full" />
            <Skeleton className="h-48" />
          </>
        }
      >
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

/** The 7 days shown in the strip: the last week, or the week around an older day. */
function weekEnd(date: string, today: string) {
  return date >= addDays(today, -6) ? today : addDays(date, 3);
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { d } = await searchParams;
  const {
    date,
    today,
    profile,
    data: [entries, metrics, workouts, week],
  } = await loadDay(d, (date, today) =>
    Promise.all([
      getEntries(date),
      getMetrics(date),
      getWorkouts(date, date),
      getHistory(weekEnd(date, today), 7),
    ]),
  );

  const totals = sumNutrients(entries);
  const isToday = date === today;
  const dayQuery = isToday ? "" : `?d=${date}`;
  const weight = metrics?.weight_kg ?? (isToday ? profile.weight_kg : null);

  const meals = MEALS.map((meal) => ({
    meal,
    entries: entries.filter((e) => (e.meal ?? "snack") === meal),
  }));
  const logged = meals.filter((m) => m.entries.length > 0);
  const empty = meals.filter((m) => m.entries.length === 0).map((m) => m.meal);

  return (
    <>
      {/* relative z-20: the animated cards below each get their own stacking layer,
          so without this the weight popover would be painted underneath them. */}
      <header className="fade-in relative z-20 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-bold">{isToday ? "היום" : formatDayLong(date)}</h1>
          {isToday ? (
            <p className="text-[13px] text-muted">{formatDayLong(date)}</p>
          ) : (
            <Link href="/" className="inline-block py-0.5 text-[13px] underline underline-offset-2">
              חזרה להיום
            </Link>
          )}
        </div>
        <div className="flex items-center gap-2">
          <WeightChip key={date} date={date} isToday={isToday} weight={weight} />
          <DayPicker date={date} today={today} />
        </div>
      </header>

      <WeekStrip week={week} date={date} today={today} goal={profile.goal_calories} />

      <section aria-label="סיכום יומי" key={date} className="grid grid-cols-2 gap-2.5">
        <GoalCard tone="cal" label="קלוריות" eaten={totals.calories} goal={profile.goal_calories} />
        <GoalCard tone="pro" label="חלבון" eaten={totals.protein_g} goal={profile.goal_protein_g} unit="ג׳" i={1} />
      </section>

      <div className="grid grid-cols-3 gap-3 px-1">
        <MiniMacro label="פחמימות" value={totals.carbs_g} goal={profile.goal_carbs_g} />
        <MiniMacro label="שומן" value={totals.fat_g} goal={profile.goal_fat_g} />
        <MiniMacro label="סיבים" value={totals.fiber_g} goal={profile.goal_fiber_g} />
      </div>

      {/* AI feedback: today only, once something is logged (no API call on an empty day). */}
      {isToday && entries.length > 0 && (
        <Suspense fallback={<Skeleton className="h-28 rounded-3xl" />}>
          <DayInsight today={today} entries={entries} profile={profile} />
        </Suspense>
      )}

      <Link
        href={`/add${dayQuery}`}
        className="flex h-14 items-center gap-2.5 rounded-full border border-border bg-surface ps-5 pe-1.5"
      >
        <span className="flex-1 text-muted">מה אכלת? אפשר לכתוב או לצלם…</span>
        <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <CameraIcon />
        </span>
      </Link>

      <section aria-labelledby="diary" className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between px-1">
          <h2 id="diary" className="text-[17px] font-semibold">
            היומן
          </h2>
          {entries.length > 0 && (
            <span className="text-[13px] text-muted">
              <span className="font-num tabular-nums">{round(totals.calories).toLocaleString("he-IL")}</span> קק״ל ·{" "}
              <span className="font-num tabular-nums">{round(totals.protein_g)}</span> ג׳ חלבון
            </span>
          )}
        </div>

        {logged.map(({ meal, entries }, i) => (
          <MealGroup
            key={`${date}-${meal}`}
            i={i}
            meal={meal}
            entries={entries}
            timeZone={profile.timezone}
            addHref={`/add?meal=${meal}${isToday ? "" : `&d=${date}`}`}
            back={`/${dayQuery}`}
          />
        ))}

        {empty.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {empty.map((meal) => (
              <Link
                key={meal}
                href={`/add?meal=${meal}${isToday ? "" : `&d=${date}`}`}
                className="flex min-h-11 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-border px-4 text-[15px] text-muted"
              >
                <PlusIcon size={16} />
                {MEAL_LABELS[meal]}
              </Link>
            ))}
          </div>
        )}
      </section>

      {(metrics || workouts.length > 0) && (
        <section aria-label="פעילות" className="flex flex-col gap-2 rounded-3xl border border-border bg-surface px-4 py-3.5 text-[13px] text-muted">
          {metrics && (
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              {metrics.steps != null && (
                <span>
                  <span className="font-num text-[17px] font-semibold text-foreground tabular-nums">
                    {metrics.steps.toLocaleString("he-IL")}
                  </span>{" "}
                  צעדים
                </span>
              )}
              {metrics.active_energy_kcal != null && (
                <span>
                  <span className="font-num text-[17px] font-semibold text-foreground tabular-nums">
                    {round(metrics.active_energy_kcal).toLocaleString("he-IL")}
                  </span>{" "}
                  קק״ל בפעילות
                </span>
              )}
              <span className="ms-auto text-xs">Apple Health</span>
            </div>
          )}
          {workouts.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-3 border-t border-border pt-2">
              <span className="truncate font-medium text-foreground">{w.title}</span>
              <span className="shrink-0">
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
        </section>
      )}
    </>
  );
}

const TONE_DOT: Record<Insight["tone"], string> = {
  good: "bg-ok",
  watch: "bg-cal",
  over: "bg-danger",
};

/** The coach's short take on today; cached server-side until the log changes. */
async function DayInsight({
  today,
  entries,
  profile,
}: {
  today: string;
  entries: FoodEntry[];
  profile: Profile;
}) {
  const insight = await getTodayInsight(today, entries, profile);
  if (!insight) return null;
  return (
    <section aria-labelledby="insight-title" className="fade-in flex flex-col gap-2 rounded-3xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="insight-title" className="flex items-center gap-1.5 text-[13px] text-muted">
          <span aria-hidden className={`h-2 w-2 rounded-full ${TONE_DOT[insight.tone]}`} />
          משוב מהמאמן
        </h2>
        <Link href="/coach" className="-my-3 flex min-h-11 items-center text-[13px] underline underline-offset-2">
          לשאול את המאמן
        </Link>
      </div>
      <p className="text-[15px] leading-snug font-medium text-pretty">{insight.headline}</p>
      {insight.tips.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm leading-relaxed text-muted marker:text-border">
          {insight.tips.slice(0, 3).map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Seven days, oldest on the right (Hebrew reading order). The bar under a day:
 * green = within 10% of the calorie goal, amber = logged but off target.
 */
function WeekStrip({
  week,
  date,
  today,
  goal,
}: {
  week: DaySummary[];
  date: string;
  today: string;
  goal: number | null;
}) {
  return (
    <nav aria-label="ימי השבוע" className="fade-in grid grid-cols-7 gap-1">
      {week.map((day) => {
        const selected = day.date === date;
        const hit =
          goal && day.entries > 0 && day.date !== today
            ? Math.abs(day.calories - goal) <= goal * 0.1
            : null;
        return (
          <Link
            key={day.date}
            href={day.date === today ? "/" : `/?d=${day.date}`}
            aria-current={selected ? "date" : undefined}
            aria-label={formatDayLong(day.date)}
            className={`flex h-16 flex-col items-center justify-center gap-1 rounded-2xl ${
              selected ? "bg-accent text-accent-foreground" : ""
            }`}
          >
            <span className="text-xs opacity-80">{weekdayLetter(day.date)}</span>
            <span className="font-num text-[17px] font-semibold tabular-nums">{dayOfMonth(day.date)}</span>
            <span
              aria-hidden
              className={`h-[3px] w-4 rounded-full ${hit === true ? "bg-ok" : hit === false ? "bg-cal" : "bg-transparent"}`}
            />
          </Link>
        );
      })}
    </nav>
  );
}

function MealGroup({
  meal,
  entries,
  timeZone,
  addHref,
  back,
  i,
}: {
  meal: Meal;
  entries: FoodEntry[];
  timeZone: string;
  addHref: string;
  back: string;
  i: number;
}) {
  const kcal = round(sumNutrients(entries).calories);
  const first = entries.reduce((a, b) => (a.eaten_at < b.eaten_at ? a : b));
  return (
    <section
      className="rise overflow-hidden rounded-3xl border border-border bg-surface"
      style={{ "--i": i } as CSSProperties}
    >
      <div className="flex items-center justify-between gap-2 ps-4 pe-1.5 pt-1.5 text-[13px] text-muted">
        <h3>
          <span className="font-semibold text-foreground">{MEAL_LABELS[meal]}</span> ·{" "}
          <span className="font-num tabular-nums">{formatTime(first.eaten_at, timeZone)}</span>
        </h3>
        <div className="flex items-center gap-1">
          <span className="font-num tabular-nums">{kcal.toLocaleString("he-IL")}</span>
          <Link
            href={addHref}
            aria-label={`הוספה ל${MEAL_LABELS[meal]}`}
            className="flex h-11 w-11 items-center justify-center rounded-full text-foreground"
          >
            <PlusIcon size={18} />
          </Link>
        </div>
      </div>
      <ul className="pb-1.5">
        {entries.map((e) => (
          <li key={e.id}>
            <Link
              href={`/entry/${e.id}?back=${encodeURIComponent(back)}`}
              className="flex min-h-13 items-center justify-between gap-3 px-4 py-1.5 transition-colors active:bg-surface-2"
            >
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[15px]">{e.name}</span>
                <span className="truncate text-xs text-muted">
                  {e.serving_description ? `${e.serving_description} · ` : ""}ח {round(e.protein_g)} · פ {round(e.carbs_g)} · ש{" "}
                  {round(e.fat_g)}
                </span>
              </span>
              <span className="font-num shrink-0 text-[15px] font-medium tabular-nums">{round(e.calories)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlusIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { Suspense } from "react";
import { Milo } from "@/components/milo";
import { Page, Skeleton } from "@/components/ui";
import { getEntries, getHistory, getMetrics, getWater, getWorkouts, loadDay } from "@/lib/data";
import { addDays, formatDayLong } from "@/lib/dates";
import { getTodayInsight } from "@/lib/insight";
import { round } from "@/lib/nutrition";
import type { FoodEntry, Profile } from "@/lib/types";
import { DayPicker, WeightChip } from "./day-controls";
import { DayView } from "./home/day-view";
import { WeekStrip } from "./home/week-strip";
import { WaterTracker } from "./home/water-tracker";

/**
 * Deliberate legacy *full* prefetch (partialPrefetching: false + the bottom nav
 * keeping tabs prefetched), so this page opens with its data. That trips the
 * dev-only "dynamic data during prefetching" insight; `instant = false` opts this
 * route out of that validation only, it doesn't change runtime behavior.
 */
export const instant = false;

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Page>
      <Suspense
        fallback={
          <>
            <Skeleton className="h-12" />
            <Skeleton className="h-14" />
            <Skeleton className="mx-auto h-52 w-52 rounded-full" />
            <div className="grid grid-cols-3 gap-2">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
            <Skeleton className="h-40" />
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

function greeting(timeZone: string) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()),
  );
  if (hour >= 5 && hour < 12) return "בוקר טוב";
  if (hour >= 12 && hour < 17) return "צהריים טובים";
  if (hour >= 17 && hour < 22) return "ערב טוב";
  return "לילה טוב";
}

async function Dashboard({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const { d } = await searchParams;
  const {
    date,
    today,
    profile,
    data: [entries, metrics, workouts, week, water],
  } = await loadDay(d, (date, today) =>
    Promise.all([
      getEntries(date),
      getMetrics(date),
      getWorkouts(date, date),
      getHistory(weekEnd(date, today), 7),
      getWater(date),
    ]),
  );

  const isToday = date === today;
  const weight = metrics?.weight_kg ?? (isToday ? profile.weight_kg : null);
  const name = profile.display_name?.trim().split(/\s+/)[0];

  return (
    <>
      {/* relative z-20: the weight popover must paint above the content below. */}
      <header className="fade-in relative z-20 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Milo mood={entries.length === 0 ? "welcome" : "idle"} size={44} className="shrink-0" />
          <div className="min-w-0">
            <h1 className="font-display truncate text-2xl leading-tight font-medium">
              {isToday ? `${greeting(profile.timezone)}${name ? `, ${name}` : ""}` : formatDayLong(date)}
            </h1>
            {isToday ? (
              <p className="text-sm text-muted">{formatDayLong(date)}</p>
            ) : (
              <Link href="/" className="inline-block py-0.5 text-sm text-accent underline underline-offset-4">
                חזרה להיום
              </Link>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <WeightChip key={date} date={date} isToday={isToday} weight={weight} />
          <DayPicker date={date} today={today} />
        </div>
      </header>

      <WeekStrip week={week} date={date} today={today} />

      <DayView
        key={date}
        date={date}
        isToday={isToday}
        serverEntries={entries}
        goals={{
          calories: profile.goal_calories,
          protein: profile.goal_protein_g,
          carbs: profile.goal_carbs_g,
          fat: profile.goal_fat_g,
        }}
        timeZone={profile.timezone}
        insight={
          isToday && entries.length > 0 ? (
            <Suspense fallback={<Skeleton className="h-28" />}>
              <DayInsight today={today} entries={entries} profile={profile} />
            </Suspense>
          ) : null
        }
      />

      <hr className="border-border" />

      <WaterTracker key={`water-${date}`} date={date} glasses={water.glasses} available={water.available} />

      {(metrics || workouts.length > 0) && (
        <section aria-label="פעילות" className="flex flex-col gap-2 text-sm text-muted">
          {metrics && (
            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
              {metrics.steps != null && (
                <span>
                  <span className="font-num text-lg font-medium text-foreground tabular-nums">
                    {metrics.steps.toLocaleString("he-IL")}
                  </span>{" "}
                  צעדים
                </span>
              )}
              {metrics.active_energy_kcal != null && (
                <span>
                  <span className="font-num text-lg font-medium text-foreground tabular-nums">
                    {round(metrics.active_energy_kcal).toLocaleString("he-IL")}
                  </span>{" "}
                  קק״ל בפעילות
                </span>
              )}
            </div>
          )}
          {workouts.map((w) => (
            <div key={w.id} className="flex items-center justify-between gap-3 border-t border-border pt-2">
              <span className="truncate font-medium text-foreground">{w.title}</span>
              <span className="shrink-0">
                {[
                  w.duration_min ? `${round(w.duration_min)} דק׳` : null,
                  w.calories ? `${round(w.calories)} קק״ל` : null,
                  w.volume_kg ? `${w.volume_kg.toLocaleString("he-IL")} ק״ג נפח` : null,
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

/** Milo's short take on today; cached server-side until the log changes. */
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
    <section
      aria-labelledby="insight-title"
      className="fade-in flex flex-col gap-3 rounded-3xl p-5"
      style={{ background: "color-mix(in srgb, var(--peach) 32%, var(--surface))" }}
    >
      <div className="flex items-center gap-2.5">
        <Milo mood="idle" size={32} />
        <h2 id="insight-title" className="font-display text-[15px] font-medium">
          תובנה קטנה על התזונה שלך
        </h2>
      </div>
      <p className="text-[16px] leading-relaxed font-medium text-pretty">{insight.headline}</p>
      {insight.tips.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 ps-5 text-[15px] leading-relaxed text-muted marker:text-faint">
          {insight.tips.slice(0, 3).map((tip, i) => (
            <li key={i}>{tip}</li>
          ))}
        </ul>
      )}
      <Link
        href="/coach"
        className="-mb-1 flex min-h-11 items-center gap-2 self-start text-sm font-medium text-accent"
      >
        <MessageCircle size={16} aria-hidden />
        לשאול את מילו
      </Link>
    </section>
  );
}


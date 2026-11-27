import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { getRecentFoods, getUserId, resolveDate } from "@/lib/data";
import { formatDayLong } from "@/lib/dates";
import { MEALS, mealForHour } from "@/lib/nutrition";
import type { Meal } from "@/lib/types";
import { AddFood } from "./add-food";

export const maxDuration = 60;

/** The food logger, drawn as a bottom sheet rising over the app. */
export default function AddPage({ searchParams }: PageProps<"/add">) {
  return (
    <main className="sheet-in mx-auto mt-3 flex w-full max-w-md flex-1 flex-col gap-4 rounded-t-[28px] border border-b-0 border-border bg-surface px-4 pt-2 pb-8">
      <span aria-hidden className="h-1.5 w-10 self-center rounded-full bg-border" />
      <Suspense fallback={<Skeleton className="h-96 bg-background" />}>
        <AddFoodLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function AddFoodLoader({ searchParams }: Pick<PageProps<"/add">, "searchParams">) {
  const { d, meal } = await searchParams;
  const [{ date, today, profile }, userId, recent] = await Promise.all([
    resolveDate(d),
    getUserId(),
    getRecentFoods(),
  ]);

  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: profile.timezone,
    }).format(new Date()),
  );
  const defaultMeal: Meal = MEALS.includes(meal as Meal) ? (meal as Meal) : mealForHour(hour);
  const backHref = date === today ? "/" : `/?d=${date}`;

  return (
    <AddFood
      // Next keeps visited pages alive (<Activity>); remount when the target day/meal changes.
      key={`${date}|${defaultMeal}`}
      date={date}
      dayLabel={date === today ? null : formatDayLong(date)}
      backHref={backHref}
      defaultMeal={defaultMeal}
      userId={userId}
      recent={recent}
    />
  );
}

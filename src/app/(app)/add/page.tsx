import { Suspense } from "react";
import { Page, Skeleton } from "@/components/ui";
import { getRecentFoods, getUserId, resolveDate } from "@/lib/data";
import { formatDayLong } from "@/lib/dates";
import { MEALS, mealForHour } from "@/lib/nutrition";
import type { Meal } from "@/lib/types";
import { AddFood } from "./add-food";

export const maxDuration = 60;

export default function AddPage({ searchParams }: PageProps<"/add">) {
  return (
    <Page>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <AddFoodLoader searchParams={searchParams} />
      </Suspense>
    </Page>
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

  return (
    <>
      <header>
        <h1 className="text-xl font-bold">הוספת אוכל</h1>
        <p className="text-xs text-muted">{date === today ? "היום" : formatDayLong(date)}</p>
      </header>
      <AddFood
        // Next keeps visited pages alive (<Activity>); remount when the target day/meal changes.
        key={`${date}|${defaultMeal}`}
        date={date}
        backHref={date === today ? "/" : `/?d=${date}`}
        defaultMeal={defaultMeal}
        userId={userId}
        recent={recent}
      />
    </>
  );
}

"use client";

import Link from "next/link";
import { Camera, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useDayEntries, usePendingEntries, type ShownEntry } from "@/components/pending-entries";
import { formatTime } from "@/lib/dates";
import { MEAL_LABELS, MEALS, round, sumNutrients } from "@/lib/nutrition";
import type { FoodEntry, Meal } from "@/lib/types";
import { DayRing } from "./day-ring";
import { MacroCards, type MacroInfo } from "./macro-cards";

type Goals = { calories: number | null; protein: number | null; carbs: number | null; fat: number | null };

/** The foods that gave the most of one macro, largest first. */
function topSources(entries: FoodEntry[], key: "protein_g" | "carbs_g" | "fat_g") {
  const byName = new Map<string, number>();
  for (const e of entries) byName.set(e.name, (byName.get(e.name) ?? 0) + Number(e[key]));
  return [...byName.entries()]
    .map(([name, grams]) => ({ name, grams }))
    .filter((t) => t.grams >= 0.5)
    .sort((a, b) => b.grams - a.grams)
    .slice(0, 3);
}

/**
 * The day's numbers and meals, computed from server entries plus unsaved local
 * changes, so adding, editing or deleting food updates everything at once.
 */
export function DayView({
  date,
  isToday,
  serverEntries,
  goals,
  timeZone,
  insight,
}: {
  date: string;
  isToday: boolean;
  serverEntries: FoodEntry[];
  goals: Goals;
  timeZone: string;
  /** Server-rendered insight card, placed between the numbers and the meals. */
  insight: ReactNode;
}) {
  const entries = useDayEntries(date, serverEntries);
  const totals = sumNutrients(entries);
  const dayQuery = isToday ? "" : `?d=${date}`;

  const meals = MEALS.map((meal) => ({ meal, entries: entries.filter((e) => (e.meal ?? "snack") === meal) }));
  const logged = meals.filter((m) => m.entries.length > 0);
  const empty = meals.filter((m) => m.entries.length === 0).map((m) => m.meal);

  const macros: MacroInfo[] = [
    {
      key: "protein", label: "חלבון", grams: totals.protein_g, goal: goals.protein, kcalPerGram: 4,
      color: "var(--pro)", top: topSources(entries, "protein_g"),
      note: "חלבון עוזר לשובע ולשמירה על השריר. עוף, דגים, ביצים, קטניות ויוגורט הם מקורות טובים.",
    },
    {
      key: "carbs", label: "פחמימות", grams: totals.carbs_g, goal: goals.carbs, kcalPerGram: 4,
      color: "var(--carb)", top: topSources(entries, "carbs_g"),
      note: "פחמימות הן מקור האנרגיה העיקרי של הגוף. דגנים מלאים, פירות וקטניות מוסיפים גם סיבים.",
    },
    {
      key: "fat", label: "שומן", grams: totals.fat_g, goal: goals.fat, kcalPerGram: 9,
      color: "var(--fat)", top: topSources(entries, "fat_g"),
      note: "שומן חיוני לספיגת ויטמינים. שמן זית, טחינה, אגוזים ואבוקדו הם בחירות טובות.",
    },
  ];

  return (
    <>
      <section aria-label="סיכום היום" className="py-2">
        <DayRing eaten={totals.calories} goal={goals.calories} protein={totals.protein_g} carbs={totals.carbs_g} fat={totals.fat_g} />
      </section>

      <MacroCards macros={macros} calories={totals.calories} />

      {insight}

      <Link
        href={`/add${dayQuery}`}
        className="flex h-14 items-center gap-3 rounded-full border border-border bg-surface ps-5 pe-1.5 transition-colors active:bg-surface-2"
      >
        <span className="flex-1 text-[15px] text-muted">
          {entries.length === 0 ? "בואו נעדכן מה אכלת היום" : "מה עוד אכלת? אפשר לכתוב או לצלם"}
        </span>
        <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
          <Camera size={20} />
        </span>
      </Link>

      <section aria-labelledby="meals-title" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="meals-title" className="font-display text-lg font-medium">
            הארוחות של היום
          </h2>
          {entries.length > 0 && (
            <span className="text-sm text-muted">
              <span className="font-num tabular-nums">{round(totals.calories).toLocaleString("he-IL")}</span> קק״ל
            </span>
          )}
        </div>

        {logged.map(({ meal, entries }, i) => (
          <MealGroup
            key={meal}
            i={i}
            meal={meal}
            entries={entries}
            timeZone={timeZone}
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
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-input px-4 text-[15px] text-muted"
              >
                <Plus size={16} aria-hidden />
                {MEAL_LABELS[meal]}
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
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
  entries: ShownEntry[];
  timeZone: string;
  addHref: string;
  back: string;
  i: number;
}) {
  const { retryAdd, discardAdd } = usePendingEntries();
  const kcal = round(sumNutrients(entries).calories);
  const first = entries.reduce((a, b) => (a.eaten_at < b.eaten_at ? a : b));
  return (
    <section className="rise overflow-hidden rounded-2xl border border-border bg-surface" style={{ "--i": i } as CSSProperties}>
      <div className="flex items-center justify-between gap-2 ps-4 pe-1.5 pt-1.5">
        <h3 className="text-[15px] font-semibold">
          {MEAL_LABELS[meal]}{" "}
          <span className="font-num text-sm font-normal text-muted tabular-nums">{formatTime(first.eaten_at, timeZone)}</span>
        </h3>
        <div className="flex items-center gap-1">
          <span className="font-num text-sm text-muted tabular-nums">{kcal.toLocaleString("he-IL")} קק״ל</span>
          <Link href={addHref} aria-label={`הוספה ל${MEAL_LABELS[meal]}`} className="flex h-11 w-11 items-center justify-center rounded-full text-accent">
            <Plus size={18} aria-hidden />
          </Link>
        </div>
      </div>
      <ul className="pb-1.5">
        {entries.map((e) => {
          const body = (
            <>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[15px]">{e.name}</span>
                <span className="truncate text-[13px] text-muted">
                  {e.pending === "saving"
                    ? "שומר…"
                    : e.pending === "failed"
                      ? "לא נשמר עדיין"
                      : `${e.serving_description ? `${e.serving_description} · ` : ""}חלבון ${round(e.protein_g)} ג׳`}
                </span>
              </span>
              <span className={`font-num shrink-0 text-[15px] tabular-nums ${e.pending ? "text-muted" : ""}`}>{round(e.calories)}</span>
            </>
          );
          return (
            <li key={e.id}>
              {e.pending === "failed" ? (
                <div className="flex min-h-13 items-center gap-2 px-4 py-1.5">
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 text-danger">{body}</span>
                  <button type="button" onClick={() => retryAdd(e.id)} aria-label={`לנסות שוב לשמור את ${e.name}`} className="flex h-11 w-11 items-center justify-center rounded-full text-accent">
                    <RotateCcw size={18} aria-hidden />
                  </button>
                  <button type="button" onClick={() => discardAdd(e.id)} aria-label={`הסרת ${e.name}`} className="flex h-11 w-11 items-center justify-center rounded-full text-muted">
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
              ) : e.pending === "saving" ? (
                <div aria-busy className="flex min-h-13 items-center justify-between gap-3 px-4 py-1.5 opacity-80">
                  {body}
                </div>
              ) : (
                <Link
                  href={`/entry/${e.id}?back=${encodeURIComponent(back)}`}
                  prefetch // full prefetch: the edit screen opens with its data
                  className="flex min-h-13 items-center justify-between gap-3 px-4 py-1.5 transition-colors active:bg-surface-2"
                >
                  {body}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

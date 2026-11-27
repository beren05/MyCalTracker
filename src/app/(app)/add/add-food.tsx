"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addEntries } from "@/app/actions";
import { useToast } from "@/components/toast";
import { MEAL_LABELS, MEAL_SHORT, MEALS } from "@/lib/nutrition";
import type { FoodEntry, Meal, NewEntry } from "@/lib/types";
import { AiTab } from "./ai-tab";
import { SearchTab } from "./search-tab";
import { ManualTab } from "./manual-tab";
import { RecentTab } from "./recent-tab";

/** "main" = describe/photo + recent foods; the rest are secondary ways in. */
type View = "main" | "search" | "barcode" | "manual";

const SECONDARY: { id: Exclude<View, "main">; label: string }[] = [
  { id: "search", label: "חיפוש במאגר" },
  { id: "barcode", label: "ברקוד" },
  { id: "manual", label: "הזנה ידנית" },
];

function SecondaryIcon({ id }: { id: Exclude<View, "main"> }) {
  const d = {
    search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
    barcode: "M4 5v14M8 5v14M11 5v14M15 5v14M18 5v14M21 5v14",
    manual: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  }[id];
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export type SaveFn = (
  entries: Omit<NewEntry, "meal">[],
  opts?: { stay?: boolean },
) => Promise<boolean>;

export function AddFood({
  date,
  dayLabel,
  backHref,
  defaultMeal,
  userId,
  recent,
}: {
  date: string;
  /** Set when logging to a past day. */
  dayLabel: string | null;
  backHref: string;
  defaultMeal: Meal;
  userId: string;
  recent: FoodEntry[];
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("main");
  const [meal, setMeal] = useState<Meal>(defaultMeal);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const save: SaveFn = (entries, opts) =>
    new Promise((resolve) => {
      startTransition(async () => {
        const result = await addEntries(
          date,
          entries.map((e) => ({ ...e, meal })),
        );
        if (result?.error) {
          toast(result.error, "error");
          return resolve(false);
        }
        toast(
          entries.length === 1
            ? `${entries[0].name} נוסף ל${MEAL_LABELS[meal]}`
            : `${entries.length} פריטים נוספו ל${MEAL_LABELS[meal]}`,
        );
        if (!opts?.stay) router.push(backHref);
        resolve(true);
      });
    });

  const secondaryTitle = SECONDARY.find((s) => s.id === view)?.label;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold">מה אכלת?</h1>
          {dayLabel && <p className="text-[13px] text-muted">{dayLabel}</p>}
        </div>
        <Link
          href={backHref}
          aria-label="סגירה"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </Link>
      </header>

      <div role="radiogroup" aria-label="ארוחה" className="grid grid-cols-4 gap-1 rounded-2xl bg-surface-2 p-1">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={meal === m}
            onClick={() => setMeal(m)}
            className={`h-11 rounded-xl text-sm transition-[background-color,color] duration-200 ${
              meal === m ? "bg-surface font-semibold text-foreground shadow-sm" : "text-muted"
            }`}
          >
            {MEAL_SHORT[m]}
          </button>
        ))}
      </div>

      {/* All views stay mounted so switching keeps their state. */}
      <div className={view === "main" ? "fade-in" : "hidden"}>
        <AiTab
          userId={userId}
          save={save}
          saving={pending}
          mealLabel={MEAL_LABELS[meal]}
          footer={
            <>
              {/* Right under the composer, so the non-AI ways in are always visible
                  without scrolling past the recent list. */}
              <div className="grid grid-cols-3 gap-2">
                {SECONDARY.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setView(s.id)}
                    className="flex h-12 items-center justify-center gap-1.5 rounded-2xl bg-surface-2 text-sm font-medium"
                  >
                    <SecondaryIcon id={s.id} />
                    {s.label}
                  </button>
                ))}
              </div>
              <RecentTab recent={recent} save={save} />
            </>
          }
        />
      </div>

      {view !== "main" && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setView("main")}
            aria-label="חזרה"
            className="-ms-2 flex h-11 w-11 items-center justify-center rounded-full"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <h2 className="font-semibold">{secondaryTitle}</h2>
        </div>
      )}
      <div className={view === "search" || view === "barcode" ? "fade-in" : "hidden"}>
        <SearchTab save={save} saving={pending} barcode={view === "barcode"} />
      </div>
      <div className={view === "manual" ? "fade-in" : "hidden"}>
        <ManualTab save={save} saving={pending} />
      </div>
    </div>
  );
}

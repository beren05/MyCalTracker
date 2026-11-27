"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addEntries } from "@/app/actions";
import { useToast } from "@/components/toast";
import { MEAL_LABELS, MEALS } from "@/lib/nutrition";
import type { FoodEntry, Meal, NewEntry } from "@/lib/types";
import { AiTab } from "./ai-tab";
import { SearchTab } from "./search-tab";
import { ManualTab } from "./manual-tab";
import { RecentTab } from "./recent-tab";

const TABS = [
  { id: "ai", label: "צילום / תיאור" },
  { id: "search", label: "חיפוש" },
  { id: "manual", label: "ידני" },
  { id: "recent", label: "אחרונים" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export type SaveFn = (
  entries: Omit<NewEntry, "meal">[],
  opts?: { stay?: boolean },
) => Promise<boolean>;

export function AddFood({
  date,
  backHref,
  defaultMeal,
  userId,
  recent,
}: {
  date: string;
  backHref: string;
  defaultMeal: Meal;
  userId: string;
  recent: FoodEntry[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("ai");
  const [meal, setMeal] = useState<Meal>(defaultMeal);
  const [status, setStatus] = useState<{ error?: string; message?: string }>();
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
          setStatus(result);
          toast(result.error, "error");
          return resolve(false);
        }
        setStatus(undefined);
        toast(
          entries.length === 1
            ? `${entries[0].name} נוסף ל${MEAL_LABELS[meal]}`
            : `${entries.length} פריטים נוספו ל${MEAL_LABELS[meal]}`,
        );
        if (!opts?.stay) router.push(backHref);
        resolve(true);
      });
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 overflow-x-auto">
        {MEALS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMeal(m)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm transition-all duration-300 ease-[var(--ease-spring)] ${
              meal === m
                ? "scale-105 border-accent bg-accent text-accent-foreground shadow-sm"
                : "border-border bg-surface text-muted"
            }`}
          >
            {MEAL_LABELS[m]}
          </button>
        ))}
      </div>

      <div className="relative grid grid-cols-4 rounded-xl bg-surface p-1 text-sm">
        {/* Sliding indicator under the active tab */}
        <span
          aria-hidden
          className="absolute inset-y-1 rounded-lg bg-background shadow-sm transition-[inset-inline-start] duration-300 ease-[var(--ease-out)]"
          style={{
            width: "calc((100% - 0.5rem) / 4)",
            insetInlineStart: `calc(0.25rem + (100% - 0.5rem) / 4 * ${TABS.findIndex((t) => t.id === tab)})`,
          }}
        />
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setStatus(undefined);
            }}
            className={`relative rounded-lg py-2 transition-colors duration-200 ${tab === t.id ? "font-semibold text-foreground" : "text-muted"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {status?.error && <p className="pop text-sm text-danger">{status.error}</p>}

      {/* All tabs stay mounted so switching keeps their state; showing one replays its fade. */}
      <div className={tab === "ai" ? "rise" : "hidden"}>
        <AiTab userId={userId} save={save} saving={pending} />
      </div>
      <div className={tab === "search" ? "rise" : "hidden"}>
        <SearchTab save={save} saving={pending} />
      </div>
      <div className={tab === "manual" ? "rise" : "hidden"}>
        <ManualTab save={save} saving={pending} />
      </div>
      <div className={tab === "recent" ? "rise" : "hidden"}>
        <RecentTab recent={recent} save={save} saving={pending} />
      </div>
    </div>
  );
}

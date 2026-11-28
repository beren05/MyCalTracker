"use client";

import { useState, type CSSProperties } from "react";
import { round } from "@/lib/nutrition";
import type { FoodEntry } from "@/lib/types";
import type { SaveFn } from "./add-food";
import { useRecentFoods } from "./use-recent-foods";

const INITIAL = 5;

/** "Again?": one tap re-logs a recent food without leaving the sheet. */
export function RecentTab({ save }: { save: SaveFn }) {
  const loaded = useRecentFoods();
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [all, setAll] = useState(false);

  // First visit on this device: a quiet placeholder while the list loads.
  if (loaded == null)
    return (
      <div aria-hidden className="flex flex-col gap-2">
        <div className="skeleton h-4 w-24 rounded-md" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-14 rounded-xl" />
        ))}
      </div>
    );
  const recent = loaded;
  if (recent.length === 0) return null;
  const shown = all ? recent : recent.slice(0, INITIAL);

  async function add(e: FoodEntry) {
    // Optimistic: show "added" at once, undo if the save fails.
    setAdded((s) => new Set(s).add(e.id));
    const ok = await save(
      [
        {
          name: e.name,
          serving_description: e.serving_description,
          calories: Number(e.calories),
          protein_g: Number(e.protein_g),
          carbs_g: Number(e.carbs_g),
          fat_g: Number(e.fat_g),
          fiber_g: Number(e.fiber_g),
          sugar_g: e.sugar_g == null ? null : Number(e.sugar_g),
          sodium_mg: e.sodium_mg == null ? null : Number(e.sodium_mg),
          source: e.source === "photo" ? "manual" : e.source,
        },
      ],
      { stay: true },
    );
    if (!ok)
      setAdded((s) => {
        const next = new Set(s);
        next.delete(e.id);
        return next;
      });
  }

  return (
    <section aria-labelledby="recent-title" className="flex flex-col">
      <h2 id="recent-title" className="mb-1 text-[13px] font-semibold text-muted">
        שוב את זה?
      </h2>
      <ul className="flex flex-col">
        {shown.map((e, i) => {
          const done = added.has(e.id);
          return (
            <li
              key={e.id}
              className="rise flex min-h-14 items-center gap-3 border-b border-border"
              style={{ "--i": Math.min(i, 8) } as CSSProperties}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px]">{e.name}</p>
                <p className="truncate text-xs text-muted">
                  {e.serving_description ? `${e.serving_description} · ` : ""}
                  <span className="font-num tabular-nums">{round(e.calories)}</span> קק״ל · ח{" "}
                  <span className="font-num tabular-nums">{round(e.protein_g)}</span>
                </p>
              </div>
              <button
                type="button"
                disabled={done}
                onClick={() => add(e)}
                aria-label={done ? `${e.name} נוסף` : `הוספת ${e.name}`}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${
                  done ? "bg-surface-2 text-ok" : "bg-accent text-accent-foreground"
                }`}
              >
                {done ? (
                  <svg className="pop" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {!all && recent.length > INITIAL && (
        <button type="button" onClick={() => setAll(true)} className="min-h-11 text-sm text-muted">
          עוד {recent.length - INITIAL} פריטים
        </button>
      )}
    </section>
  );
}

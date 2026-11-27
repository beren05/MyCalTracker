"use client";

import { useState, type CSSProperties } from "react";
import { round } from "@/lib/nutrition";
import type { FoodEntry } from "@/lib/types";
import type { SaveFn } from "./add-food";

export function RecentTab({
  recent,
  save,
}: {
  recent: FoodEntry[];
  save: SaveFn;
  saving?: boolean;
}) {
  const [added, setAdded] = useState<Set<string>>(new Set());

  if (recent.length === 0) {
    return <p className="text-center text-sm text-muted">עוד אין פריטים קודמים.</p>;
  }

  return (
    <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface">
      {recent.map((e, i) => (
        <li
          key={e.id}
          className="rise flex items-center justify-between gap-3 px-3 py-2.5"
          style={{ "--i": Math.min(i, 10) } as CSSProperties}
        >
          <div className="min-w-0">
            <p className="truncate">{e.name}</p>
            <p className="truncate text-xs text-muted">
              {e.serving_description ? `${e.serving_description} · ` : ""}
              {round(e.calories)} קק״ל · ח {round(e.protein_g)}
            </p>
          </div>
          <button
            type="button"
            disabled={added.has(e.id)}
            onClick={async () => {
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
            }}
            className={`h-9 shrink-0 rounded-full px-4 text-sm transition-colors duration-300 ${
              added.has(e.id) ? "bg-accent/15 text-accent" : "bg-accent text-accent-foreground"
            }`}
          >
            {added.has(e.id) ? <span className="pop inline-block">נוסף ✓</span> : "הוספה"}
          </button>
        </li>
      ))}
    </ul>
  );
}

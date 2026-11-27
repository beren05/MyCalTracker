"use client";

import { useEffect, useState, type CSSProperties } from "react";

// Results per query for this session, so going back/forth is instant.
const cache = new Map<string, FoodSearchResult[]>();
import { buttonClass, inputClass } from "@/components/ui";
import { round } from "@/lib/nutrition";
import type { FoodSearchResult } from "@/lib/types";
import type { SaveFn } from "./add-food";

export function SearchTab({
  save,
  saving,
  barcode = false,
}: {
  save: SaveFn;
  saving: boolean;
  /** Barcode mode: digits keyboard. Same search either way (barcodes are matched by number). */
  barcode?: boolean;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoodSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<FoodSearchResult | null>(null);
  const [grams, setGrams] = useState("100");

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    if (cache.has(query)) return; // rendered straight from the cache below
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/food-search?q=${encodeURIComponent(query)}`, {
          signal: ctrl.signal,
        });
        const json = await res.json();
        setResults(json.results ?? []);
        if (!json.error) cache.set(query, json.results ?? []);
        if (json.error) setError(json.error);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("החיפוש נכשל");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  if (selected) {
    const g = Math.max(0, parseFloat(grams.replace(",", ".")) || 0);
    const f = g / 100;
    const p = selected.per100g;
    const n = {
      calories: p.calories * f,
      protein_g: p.protein_g * f,
      carbs_g: p.carbs_g * f,
      fat_g: p.fat_g * f,
      fiber_g: p.fiber_g * f,
    };
    const cells: [string, number][] = [
      ["קק״ל", round(n.calories)],
      ["חלבון", round(n.protein_g, 1)],
      ["פחמ׳", round(n.carbs_g, 1)],
      ["שומן", round(n.fat_g, 1)],
      ["סיבים", round(n.fiber_g, 1)],
    ];
    return (
      <div className="rise flex flex-col gap-3">
        <div className="rounded-3xl border border-border bg-background p-4">
          <p className="font-semibold">{selected.name}</p>
          {selected.brand && <p className="text-sm text-muted">{selected.brand}</p>}
          <p className="mt-1 text-xs text-muted">
            ל-100 ג׳: {round(p.calories)} קק״ל · ח {round(p.protein_g, 1)} · פ {round(p.carbs_g, 1)} · ש{" "}
            {round(p.fat_g, 1)}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label htmlFor="grams" className="text-muted">
            כמות (גרם)
          </label>
          <input
            id="grams"
            inputMode="decimal"
            enterKeyHint="done"
            value={grams}
            onChange={(e) => setGrams(e.target.value)}
            className={`${inputClass} w-28 text-center tabular-nums`}
          />
          {selected.servingGrams && (
            <button
              type="button"
              onClick={() => setGrams(String(selected.servingGrams))}
              className="min-h-11 text-sm font-medium underline underline-offset-2"
            >
              מנה ({selected.servingGrams} ג׳)
            </button>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1 rounded-2xl bg-surface-2 p-3 text-center text-sm">
          {cells.map(([label, v]) => (
            <div key={label}>
              <p className="font-num font-semibold tabular-nums">{v}</p>
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={saving || g <= 0}
          onClick={() =>
            save([
              {
                ...n,
                name: selected.brand ? `${selected.name} (${selected.brand})` : selected.name,
                serving_description: `${g} גרם`,
                sugar_g: p.sugar_g == null ? null : p.sugar_g * f,
                sodium_mg: p.sodium_mg == null ? null : p.sodium_mg * f,
                source: /^\d{8,14}$/.test(q.trim()) ? "barcode" : "database",
              },
            ])
          }
          className={`${buttonClass} rounded-full`}
        >
          {saving ? "שומר…" : "הוספה ליומן"}
        </button>
        <button type="button" onClick={() => setSelected(null)} className="min-h-11 text-sm text-muted">
          חזרה לתוצאות
        </button>
      </div>
    );
  }

  const showResults = q.trim().length >= 2;
  const cached = cache.get(q.trim());
  const shown = cached ?? results;
  const isLoading = loading && !cached;

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={barcode ? "מספר ברקוד" : "חיפוש מוצר"}
        inputMode={barcode ? "numeric" : "search"}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={barcode ? "המספר שמתחת לברקוד…" : "שם מוצר או מותג…"}
        className={inputClass}
      />
      <p className="text-xs text-muted">
        מקורות: Open Food Facts (כולל מוצרים ישראליים) ו-USDA (חיפוש באנגלית). לאוכל ביתי או ממסעדה
        עדיף לתאר או לצלם במסך הקודם.
      </p>
      {isLoading && (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-12 rounded-xl" />
          ))}
        </div>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {showResults && !isLoading && shown.length === 0 && !error && (
        <p className="text-center text-sm text-muted">לא נמצאו תוצאות</p>
      )}
      {showResults && shown.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-3xl border border-border bg-background">
          {shown.map((r, i) => (
            <li key={r.id} className="rise" style={{ "--i": Math.min(i, 10) } as CSSProperties}>
              <button
                type="button"
                onClick={() => {
                  setSelected(r);
                  setGrams(String(r.servingGrams ?? 100));
                }}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2.5 text-start"
              >
                <span className="min-w-0">
                  <span className="block truncate">{r.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {[r.brand, r.source === "usda" ? "USDA" : "OFF"].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-muted">
                  {round(r.per100g.calories)} / 100ג׳
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

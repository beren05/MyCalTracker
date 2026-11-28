"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fromDraft, NutrientFields, toDraft } from "@/components/nutrient-fields";
import { usePendingEntries } from "@/components/pending-entries";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { MEAL_LABELS, MEALS } from "@/lib/nutrition";
import type { FoodEntry, Meal } from "@/lib/types";

/**
 * Edits apply at once and save in the background (PendingEntriesProvider rolls
 * back and offers a retry if the save fails). Delete hides the entry with an
 * undo window instead of a confirm dialog.
 */
export function EditEntryForm({ entry, backHref }: { entry: FoodEntry; backHref: string }) {
  const router = useRouter();
  const { edit, remove } = usePendingEntries();
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState(() =>
    toDraft({
      calories: Number(entry.calories),
      protein_g: Number(entry.protein_g),
      carbs_g: Number(entry.carbs_g),
      fat_g: Number(entry.fat_g),
      fiber_g: Number(entry.fiber_g),
    }),
  );

  return (
    <form
      className="rise flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        if (!name) {
          setError("צריך שם לפריט");
          return;
        }
        edit(entry.id, {
          name,
          serving_description: String(form.get("serving_description") ?? "").trim() || null,
          meal: String(form.get("meal")) as Meal,
          ...fromDraft(values),
        });
        router.push(backHref);
      }}
    >
      <Field label="שם">
        <input name="name" required defaultValue={entry.name} className={inputClass} />
      </Field>
      <Field label="מנה">
        <input name="serving_description" defaultValue={entry.serving_description ?? ""} className={inputClass} />
      </Field>
      <Field label="ארוחה">
        <select name="meal" defaultValue={entry.meal ?? "snack"} className={inputClass}>
          {MEALS.map((m) => (
            <option key={m} value={m}>
              {MEAL_LABELS[m]}
            </option>
          ))}
        </select>
      </Field>
      <NutrientFields value={values} onChange={setValues} />
      {entry.ai_confidence != null && (
        <p className="text-sm text-muted">
          ערכים משוערים מניתוח AI (רמת ביטחון {Math.round(Number(entry.ai_confidence) * 100)}%). אפשר לתקן אותם כאן.
        </p>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      <button className={buttonClass}>שמירה</button>
      <div className="flex items-center justify-between">
        <Link href={backHref} className="flex min-h-11 items-center px-1 text-sm text-muted">
          ביטול
        </Link>
        <button
          type="button"
          onClick={() => {
            remove({ id: entry.id, name: entry.name });
            router.push(backHref);
          }}
          className="min-h-11 px-1 text-sm text-danger"
        >
          מחיקה
        </button>
      </div>
    </form>
  );
}

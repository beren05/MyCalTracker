"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { deleteEntry, updateEntry } from "@/app/actions";
import { NutrientFields, toDraft } from "@/components/nutrient-fields";
import { useToast } from "@/components/toast";
import { buttonClass, Field, FormStatus, inputClass } from "@/components/ui";
import { MEAL_LABELS, MEALS } from "@/lib/nutrition";
import type { FoodEntry } from "@/lib/types";

export function EditEntryForm({ entry, backHref }: { entry: FoodEntry; backHref: string }) {
  const [state, action, pending] = useActionState(updateEntry.bind(null, entry.id), undefined);
  const [values, setValues] = useState(() =>
    toDraft({
      calories: Number(entry.calories),
      protein_g: Number(entry.protein_g),
      carbs_g: Number(entry.carbs_g),
      fat_g: Number(entry.fat_g),
      fiber_g: Number(entry.fiber_g),
    }),
  );
  const [deleting, startDelete] = useTransition();
  const toast = useToast();

  return (
    <form action={action} className="rise flex flex-col gap-3">
      <input type="hidden" name="back" value={backHref} />
      <Field label="שם">
        <input name="name" required defaultValue={entry.name} className={inputClass} />
      </Field>
      <Field label="מנה">
        <input
          name="serving_description"
          defaultValue={entry.serving_description ?? ""}
          className={inputClass}
        />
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
      <NutrientFields named value={values} onChange={setValues} />
      {entry.ai_confidence != null && (
        <p className="text-xs text-muted">
          הערכת AI · רמת ביטחון {Math.round(Number(entry.ai_confidence) * 100)}%
        </p>
      )}

      <FormStatus state={state} />

      <button disabled={pending} className={buttonClass}>
        {pending ? "שומר…" : "שמירה"}
      </button>
      <div className="flex items-center justify-between">
        <Link href={backHref} className="flex min-h-11 items-center px-1 text-sm text-muted">
          ביטול
        </Link>
        <button
          type="button"
          disabled={deleting}
          onClick={() => {
            if (confirm("למחוק את הפריט?")) {
              startDelete(async () => {
                toast(`${entry.name} נמחק`);
                await deleteEntry(entry.id, backHref);
              });
            }
          }}
          className="min-h-11 px-1 text-sm text-danger"
        >
          {deleting ? "מוחק…" : "מחיקה"}
        </button>
      </div>
    </form>
  );
}

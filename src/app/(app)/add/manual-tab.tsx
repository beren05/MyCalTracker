"use client";

import { useState } from "react";
import { buttonClass, Field, inputClass } from "@/components/ui";
import { fromDraft, NutrientFields, type NutrientDraft } from "@/components/nutrient-fields";
import type { SaveFn } from "./add-food";

const EMPTY: NutrientDraft = { calories: "", protein_g: "", carbs_g: "", fat_g: "", fiber_g: "" };

export function ManualTab({ save, saving }: { save: SaveFn; saving: boolean }) {
  const [name, setName] = useState("");
  const [serving, setServing] = useState("");
  const [values, setValues] = useState<NutrientDraft>(EMPTY);

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save([
          {
            ...fromDraft(values),
            name: name.trim(),
            serving_description: serving.trim() || null,
            source: "manual",
          },
        ]);
      }}
    >
      <Field label="שם">
        <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>
      <Field label="מנה (לא חובה)">
        <input
          value={serving}
          onChange={(e) => setServing(e.target.value)}
          placeholder="למשל: כוס, 150 גרם"
          className={inputClass}
        />
      </Field>
      <NutrientFields value={values} onChange={setValues} />
      <button disabled={saving || !name.trim()} className={`${buttonClass} rounded-full`}>
        {saving ? "שומר…" : "הוספה ליומן"}
      </button>
    </form>
  );
}

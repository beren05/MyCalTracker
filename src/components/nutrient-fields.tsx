"use client";

import { inputClass } from "./ui";

export type NutrientDraft = {
  calories: string;
  protein_g: string;
  carbs_g: string;
  fat_g: string;
  fiber_g: string;
};

export const NUTRIENT_FIELDS: { key: keyof NutrientDraft; label: string }[] = [
  { key: "calories", label: 'קק"ל' },
  { key: "protein_g", label: "חלבון" },
  { key: "carbs_g", label: "פחמ׳" },
  { key: "fat_g", label: "שומן" },
  { key: "fiber_g", label: "סיבים" },
];

export function toDraft(n: Record<keyof NutrientDraft, number>): NutrientDraft {
  const fmt = (v: number) => String(Math.round(v * 10) / 10);
  return {
    calories: String(Math.round(n.calories)),
    protein_g: fmt(n.protein_g),
    carbs_g: fmt(n.carbs_g),
    fat_g: fmt(n.fat_g),
    fiber_g: fmt(n.fiber_g),
  };
}

export function fromDraft(d: NutrientDraft) {
  const n = (s: string) => {
    const v = parseFloat(s.replace(",", "."));
    return Number.isFinite(v) && v >= 0 ? v : 0;
  };
  return {
    calories: n(d.calories),
    protein_g: n(d.protein_g),
    carbs_g: n(d.carbs_g),
    fat_g: n(d.fat_g),
    fiber_g: n(d.fiber_g),
  };
}

/** Five compact numeric inputs. Uncontrolled `name`s when used inside a <form>. */
export function NutrientFields({
  value,
  onChange,
  named = false,
}: {
  value: NutrientDraft;
  onChange?: (v: NutrientDraft) => void;
  named?: boolean;
}) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {NUTRIENT_FIELDS.map(({ key, label }) => (
        <label key={key} className="flex flex-col gap-0.5 text-center text-[11px] text-muted">
          {label}
          <input
            name={named ? key : undefined}
            inputMode="decimal"
            value={value[key]}
            onChange={(e) => onChange?.({ ...value, [key]: e.target.value })}
            className={`${inputClass} h-10 px-1 text-center text-sm text-foreground tabular-nums`}
          />
        </label>
      ))}
    </div>
  );
}

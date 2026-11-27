"use client";

import { useActionState, useRef, useState } from "react";
import { saveProfile } from "@/app/actions";
import { buttonClass, Field, FormStatus, inputClass } from "@/components/ui";
import { ageFrom } from "@/lib/dates";
import { ACTIVITY_LABELS, GOAL_LABELS, suggestGoals } from "@/lib/nutrition";
import type { ActivityLevel, GoalType, Profile } from "@/lib/types";

const TIMEZONES = ["Asia/Jerusalem", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles"];

export function ProfileForm({ profile, today }: { profile: Profile; today: string }) {
  const [state, action, pending] = useActionState(saveProfile, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  const [hint, setHint] = useState<string | null>(null);

  const goalKeys = ["goal_calories", "goal_protein_g", "goal_carbs_g", "goal_fat_g", "goal_fiber_g"] as const;

  function suggest() {
    const form = formRef.current!;
    const v = (name: string) => (form.elements.namedItem(name) as HTMLInputElement).value;
    const num = (name: string) => (v(name) ? Number(v(name)) : null);
    const s = suggestGoals({
      sex: (v("sex") || null) as Profile["sex"],
      age: ageFrom(v("birth_date") || null, today),
      height_cm: num("height_cm"),
      weight_kg: num("weight_kg"),
      activity_level: (v("activity_level") || null) as ActivityLevel | null,
      goal_type: (v("goal_type") || null) as GoalType | null,
    });
    if (!s) {
      setHint("כדי לחשב צריך מין, תאריך לידה, גובה ומשקל");
      return;
    }
    const values = {
      goal_calories: s.calories,
      goal_protein_g: s.protein_g,
      goal_carbs_g: s.carbs_g,
      goal_fat_g: s.fat_g,
      goal_fiber_g: s.fiber_g,
    };
    for (const k of goalKeys) {
      (form.elements.namedItem(k) as HTMLInputElement).value = String(values[k]);
    }
    setHint(`הוצאה יומית משוערת (TDEE): ${s.tdee.toLocaleString("he-IL")} קק"ל. אפשר לערוך ואז לשמור.`);
  }

  const timezones = TIMEZONES.includes(profile.timezone) ? TIMEZONES : [profile.timezone, ...TIMEZONES];

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <h2 className="font-semibold">פרופיל</h2>
      <Field label="שם">
        <input name="display_name" defaultValue={profile.display_name ?? ""} className={inputClass} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="מין">
          <select name="sex" defaultValue={profile.sex ?? ""} className={inputClass}>
            <option value="">—</option>
            <option value="male">זכר</option>
            <option value="female">נקבה</option>
          </select>
        </Field>
        <Field label="תאריך לידה">
          <input type="date" name="birth_date" defaultValue={profile.birth_date ?? ""} className={inputClass} />
        </Field>
        <Field label='גובה (ס"מ)'>
          <input name="height_cm" inputMode="decimal" defaultValue={profile.height_cm ?? ""} className={inputClass} />
        </Field>
        <Field label='משקל (ק"ג)'>
          <input name="weight_kg" inputMode="decimal" defaultValue={profile.weight_kg ?? ""} className={inputClass} />
        </Field>
      </div>
      <Field label="רמת פעילות">
        <select name="activity_level" defaultValue={profile.activity_level ?? ""} className={inputClass}>
          <option value="">—</option>
          {Object.entries(ACTIVITY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="מטרה">
        <select name="goal_type" defaultValue={profile.goal_type ?? ""} className={inputClass}>
          <option value="">—</option>
          {Object.entries(GOAL_LABELS).map(([k, label]) => (
            <option key={k} value={k}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="אזור זמן">
        <select name="timezone" defaultValue={profile.timezone} className={inputClass} dir="ltr">
          {timezones.map((tz) => (
            <option key={tz} value={tz}>{tz}</option>
          ))}
        </select>
      </Field>

      <div className="mt-2 flex items-center justify-between">
        <h2 className="font-semibold">יעדים יומיים</h2>
        <button type="button" onClick={suggest} className="-my-2 min-h-11 text-sm font-medium underline underline-offset-2">
          חישוב אוטומטי
        </button>
      </div>
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label='קלוריות (קק"ל)'>
          <input name="goal_calories" inputMode="numeric" defaultValue={profile.goal_calories ?? ""} className={inputClass} />
        </Field>
        <Field label="חלבון (ג׳)">
          <input name="goal_protein_g" inputMode="numeric" defaultValue={profile.goal_protein_g ?? ""} className={inputClass} />
        </Field>
        <Field label="פחמימות (ג׳)">
          <input name="goal_carbs_g" inputMode="numeric" defaultValue={profile.goal_carbs_g ?? ""} className={inputClass} />
        </Field>
        <Field label="שומן (ג׳)">
          <input name="goal_fat_g" inputMode="numeric" defaultValue={profile.goal_fat_g ?? ""} className={inputClass} />
        </Field>
        <Field label="סיבים (ג׳)">
          <input name="goal_fiber_g" inputMode="numeric" defaultValue={profile.goal_fiber_g ?? ""} className={inputClass} />
        </Field>
      </div>

      <FormStatus state={state} />
      <button disabled={pending} className={buttonClass}>
        {pending ? "שומר…" : "שמירה"}
      </button>
    </form>
  );
}

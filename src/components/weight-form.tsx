"use client";

import { useActionState } from "react";
import { logWeight } from "@/app/actions";
import { FormStatus, inputClass } from "./ui";

/** Saves the weight for `date` (today, or a past day being viewed). */
export function WeightForm({
  date,
  isToday,
  defaultWeight,
  onOptimistic,
}: {
  date: string;
  isToday: boolean;
  defaultWeight: number | null;
  /** Called with the new weight before saving, and with null if the save fails. */
  onOptimistic?: (kg: number | null) => void;
}) {
  const [state, action, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof logWeight>>, formData: FormData) => {
      const kg = Number(String(formData.get("weight_kg") ?? "").replace(",", "."));
      if (Number.isFinite(kg) && kg >= 20 && kg <= 400) onOptimistic?.(kg);
      const result = await logWeight(prev, formData);
      if (result?.error) onOptimistic?.(null);
      return result;
    },
    undefined,
  );
  return (
    <form action={action} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <input type="hidden" name="date" value={date} />
        <input
          name="weight_kg"
          inputMode="decimal"
          enterKeyHint="done"
          required
          defaultValue={defaultWeight ?? ""}
          placeholder={isToday ? 'משקל היום (ק"ג)' : 'משקל ביום זה (ק"ג)'}
          aria-label='משקל (ק"ג)'
          className={`${inputClass} flex-1 tabular-nums`}
        />
        <button
          disabled={pending}
          className="h-11 shrink-0 rounded-xl bg-accent px-4 font-semibold text-accent-foreground disabled:opacity-60"
        >
          {pending ? "שומר…" : "שמירה"}
        </button>
      </div>
      <FormStatus state={state} />
    </form>
  );
}

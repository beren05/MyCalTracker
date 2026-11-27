"use client";

import { useActionState, useState, useTransition } from "react";
import { saveHevyKey, syncHevy, type ActionResult } from "@/app/actions";
import { FormStatus, inputClass, secondaryButtonClass } from "@/components/ui";

export function HevyForm({ hasKey, lastSync }: { hasKey: boolean; lastSync: string | null }) {
  const [state, action, pending] = useActionState(saveHevyKey, undefined);
  const [syncing, startSync] = useTransition();
  const [syncResult, setSyncResult] = useState<ActionResult>();

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted">
        דורש Hevy Pro. את המפתח מקבלים ב-
        <a href="https://hevy.com/settings?developer" target="_blank" rel="noreferrer" className="underline underline-offset-2" dir="ltr">
          hevy.com/settings?developer
        </a>
        . האימונים מסונכרנים לצד השרת בלבד.
      </p>
      <form action={action} className="flex gap-2">
        <input
          name="hevy_api_key"
          type="password"
          autoComplete="off"
          placeholder={hasKey ? "••••••••  (מוגדר — השאר/י ריק כדי להסיר)" : "Hevy API key"}
          className={`${inputClass} flex-1`}
          dir="ltr"
        />
        <button disabled={pending} className={secondaryButtonClass}>
          {pending ? "…" : "שמירה"}
        </button>
      </form>
      <FormStatus state={state} />
      {hasKey && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted">
            סנכרון אחרון: {lastSync ? new Date(lastSync).toLocaleString("he-IL") : "אף פעם"}
          </span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => startSync(async () => setSyncResult(await syncHevy()))}
            className="min-h-11 font-medium underline underline-offset-2 disabled:opacity-60"
          >
            {syncing ? "מסנכרן…" : "סנכרון עכשיו"}
          </button>
        </div>
      )}
      <FormStatus state={syncResult} />
    </div>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <div className="flex gap-2">
        <code className="flex-1 truncate rounded-lg bg-background px-2 py-2 text-xs" dir="ltr">
          {value}
        </code>
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="min-h-11 shrink-0 rounded-lg border border-border px-3 text-xs"
        >
          {copied ? "הועתק" : "העתקה"}
        </button>
      </div>
    </div>
  );
}

export function HealthSetup({ url, token }: { url: string; token: string }) {
  const example = JSON.stringify(
    {
      steps: 8432,
      active_energy_kcal: 512,
      resting_energy_kcal: 1650,
      weight_kg: 78.4,
      workouts: [{ title: "ריצה", start: "2026-11-27T07:00:00+02:00", duration_min: 35, calories: 380 }],
    },
    null,
    2,
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-muted">
        אין ל-Apple Health ממשק ווב, אז הנתונים נשלחים מקיצור דרך (Shortcuts) באייפון. כל השדות אופציונליים.
      </p>
      <CopyRow label="כתובת" value={url} />
      <CopyRow label="Authorization header" value={`Bearer ${token}`} />

      <details className="rounded-xl bg-background p-3">
        <summary className="-m-3 p-3 font-medium">איך בונים את קיצור הדרך</summary>
        <ol className="mt-2 flex list-decimal flex-col gap-1.5 ps-5 text-muted">
          <li>באפליקציית קיצורים: קיצור חדש.</li>
          <li>
            הוסיפו &quot;מציאת דגימות בריאות&quot; (Find Health Samples) עבור <b>צעדים</b>, היום, וחשבו סכום
            (Calculate Statistics → Sum). חזרו על זה עבור <b>אנרגיה פעילה</b> ו<b>אנרגיה במנוחה</b>.
          </li>
          <li>למשקל: Find Health Samples → משקל גוף, מיון לפי תאריך, הגבלה ל-1.</li>
          <li>
            הוסיפו &quot;קבלת תוכן של כתובת URL&quot; (Get Contents of URL): שיטה POST, Header בשם
            Authorization עם הערך שלמעלה, וגוף JSON עם המפתחות steps, active_energy_kcal,
            resting_energy_kcal, weight_kg.
          </li>
          <li>
            בלשונית אוטומציה: &quot;שעה ביום&quot; (למשל 23:30 וגם בצהריים), להפעיל מיד בלי לשאול.
          </li>
        </ol>
        <p className="mt-2 text-xs text-muted">דוגמת גוף בקשה:</p>
        <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-2 text-[11px]" dir="ltr">
          {example}
        </pre>
      </details>
    </div>
  );
}

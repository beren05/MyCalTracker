"use client";

import { useActionState, useState, useTransition, type ReactNode } from "react";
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

/** Name of the published shortcut (public/MyCal.shortcut imports under this name). */
const SHORTCUT_NAME = "MyCal Health Sync";
const RUN_URL = `shortcuts://run-shortcut?name=${encodeURIComponent(SHORTCUT_NAME)}`;

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="font-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold"
      >
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="font-medium text-foreground">{title}</p>
        {children}
      </div>
    </li>
  );
}

const actionLink =
  "flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold";

export function HealthSetup({ url, token }: { url: string; token: string }) {
  const example = JSON.stringify(
    {
      steps: 8432,
      active_energy_kcal: 512,
      resting_energy_kcal: 1650,
      workouts: [{ title: "ריצה", start: "2026-11-27T07:00:00+02:00", duration_min: 35, calories: 380 }],
    },
    null,
    2,
  );

  return (
    <div className="flex flex-col gap-4 text-sm">
      <p className="text-muted">
        אין ל-Apple Health ממשק ווב, אז קיצור דרך באייפון שולח לכאן את הצעדים והאנרגיה של היום. המשקל נרשם רק באפליקציה.
      </p>

      <ol className="flex flex-col gap-4">
        <Step n={1} title="התקנת קיצור הדרך">
          <a href="/MyCal.shortcut" download="MyCal Health Sync.shortcut" className={`${actionLink} bg-accent text-accent-foreground`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
            התקנת &quot;{SHORTCUT_NAME}&quot;
          </a>
          <p className="text-xs text-muted">
            אם נפתח חלון הורדה: הורידו, פתחו את הקובץ מ&quot;הורדות&quot; ואשרו &quot;הוספת קיצור דרך&quot;.
          </p>
        </Step>

        <Step n={2} title="העתקת הטוקן שלך">
          <CopyRow label="טוקן אישי (אל תשתפו)" value={token} />
        </Step>

        <Step n={3} title="הרצה ראשונה">
          <a href={RUN_URL} className={`${actionLink} bg-surface-2`}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
            </svg>
            הרצת קיצור הדרך עכשיו
          </a>
          <p className="text-xs text-muted">
            בהרצה הראשונה הוא יבקש את הטוקן: הדביקו אותו. מאז הוא זוכר אותו (בקובץ mycal-token.txt בתיקיית
            Shortcuts ב-iCloud Drive) ושולח את הנתונים בלי לשאול.
          </p>
        </Step>

        <Step n={4} title="הרצה אוטומטית">
          <p className="text-muted">
            באפליקציית קיצורים ← אוטומציה ← + ← &quot;שעה ביום&quot;, יומי, &quot;הפעלה מיידית&quot;, ובחרו את
            &quot;{SHORTCUT_NAME}&quot;. מומלץ כמה פעמים ביום, ובמיוחד ב-23:45.
          </p>
        </Step>
      </ol>

      <details className="rounded-xl bg-background p-3">
        <summary className="-m-3 p-3 font-medium">בנייה ידנית / פרטים טכניים</summary>
        <div className="mt-2 flex flex-col gap-3">
          <CopyRow label="כתובת" value={url} />
          <CopyRow label="Authorization header" value={`Bearer ${token}`} />
          <p className="text-muted">
            בקשת POST עם גוף JSON. כל השדות אופציונליים, והמפתחות באותיות קטנות בדיוק כך: steps,
            active_energy_kcal, resting_energy_kcal. אפשר לשלוח מספרים גם כטקסט. משקל לא מתקבל מכאן.
          </p>
          <pre className="overflow-x-auto rounded-lg bg-surface p-2 text-[11px]" dir="ltr">
            {example}
          </pre>
        </div>
      </details>
    </div>
  );
}

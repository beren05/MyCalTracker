"use client";

import { useActionState, useState } from "react";
import { authWithEmail } from "./actions";

export function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, action, pending] = useActionState(authWithEmail, undefined);

  const inputClass =
    "h-12 w-full rounded-xl border border-border bg-surface px-4 outline-none focus:border-accent";

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="mode" value={mode} />
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        spellCheck={false}
        autoCapitalize="none"
        placeholder="אימייל"
        dir="ltr"
        className={`${inputClass} text-end placeholder:text-end`}
      />
      <input
        name="password"
        type="password"
        required
        autoComplete={mode === "signin" ? "current-password" : "new-password"}
        placeholder="סיסמה"
        dir="ltr"
        className={`${inputClass} text-end placeholder:text-end`}
      />

      {state?.error && <p className="text-sm text-danger">{state.error}</p>}

      <button
        disabled={pending}
        className="h-12 rounded-xl bg-accent font-semibold text-accent-foreground disabled:opacity-60"
      >
        {pending ? "רגע…" : mode === "signin" ? "התחברות" : "הרשמה"}
      </button>

      <button
        type="button"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        className="min-h-11 text-sm text-muted"
      >
        {mode === "signin" ? "אין לך חשבון? להרשמה" : "יש לך חשבון? להתחברות"}
      </button>
    </form>
  );
}

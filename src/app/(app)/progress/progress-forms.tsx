"use client";

import { useState, useTransition } from "react";
import { syncHevy, type ActionResult } from "@/app/actions";

export function HevySyncButton() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ActionResult>();
  return (
    <div className="flex items-center gap-2">
      {result && (
        <span className={`text-xs ${result.error ? "text-danger" : "text-muted"}`}>
          {result.error ?? result.message}
        </span>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setResult(await syncHevy()))}
        className="min-h-11 text-sm font-medium underline underline-offset-2 disabled:opacity-60"
      >
        {pending ? "מסנכרן…" : "סנכרון Hevy"}
      </button>
    </div>
  );
}

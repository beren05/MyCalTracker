"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { dismissCoachProposal, logCoachProposal } from "@/app/actions";
import { useToast } from "@/components/toast";
import { formatDayLong } from "@/lib/dates";
import { MEAL_LABELS, round, sumNutrients } from "@/lib/nutrition";
import type { FoodProposal, ProposalItem } from "@/lib/types";

const STEP = 0.5;
const MAX_FACTOR = 4;

type Row = { key: number; item: ProposalItem; factor: number };

function scaled({ item, factor }: Row): ProposalItem {
  return {
    ...item,
    serving_description: factor === 1 ? item.serving_description : `${item.serving_description} ×${factor}`,
    calories: Math.round(item.calories * factor),
    protein_g: round(item.protein_g * factor, 1),
    carbs_g: round(item.carbs_g * factor, 1),
    fat_g: round(item.fat_g * factor, 1),
    fiber_g: round(item.fiber_g * factor, 1),
  };
}

/**
 * Food the coach proposed to log. Nothing is saved until "הוספה ליומן";
 * "עריכה" adjusts portions or removes items first.
 */
export function ProposalCard({
  messageId,
  index,
  proposal,
}: {
  /** Null while the reply is still streaming (the message isn't saved yet). */
  messageId: string | null;
  index: number;
  proposal: FoodProposal;
}) {
  const [rows, setRows] = useState<Row[]>(() => proposal.items.map((item, key) => ({ key, item, factor: 1 })));
  const [status, setStatus] = useState(proposal.status);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const items = rows.map(scaled);
  const totals = sumNutrients(items);
  const label = `${MEAL_LABELS[proposal.meal]} · ${formatDayLong(proposal.date)}`;

  function setFactor(key: number, factor: number) {
    const f = Math.min(MAX_FACTOR, Math.max(STEP, factor));
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, factor: f } : r)));
  }

  function confirm() {
    if (!messageId) return;
    startTransition(async () => {
      const result = await logCoachProposal(messageId, index, items);
      if (result?.error) {
        toast(result.error, "error");
        return;
      }
      setStatus("logged");
      setEditing(false);
      toast(items.length === 1 ? `${items[0].name} נוסף ל${MEAL_LABELS[proposal.meal]}` : `${items.length} פריטים נוספו ל${MEAL_LABELS[proposal.meal]}`);
    });
  }

  function dismiss() {
    if (!messageId) return;
    startTransition(async () => {
      const result = await dismissCoachProposal(messageId, index);
      if (result?.error) toast(result.error, "error");
      else setStatus("dismissed");
    });
  }

  return (
    <section
      aria-label={`הצעת רישום: ${label}`}
      className={`rise flex w-full flex-col gap-2 self-end rounded-3xl border border-border bg-surface p-3.5 ${
        status === "dismissed" ? "opacity-60" : ""
      }`}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-muted">{label}</p>
          <p className="text-[15px]">
            <span className="font-num font-semibold tabular-nums">{round(totals.calories).toLocaleString("he-IL")}</span> קק״ל ·{" "}
            <span className="font-num font-semibold tabular-nums">{round(totals.protein_g)}</span> ג׳ חלבון
          </p>
        </div>
        <span aria-hidden className="mt-1.5 flex shrink-0 gap-1">
          <span className="h-2 w-2 rounded-full bg-cal" />
          <span className="h-2 w-2 rounded-full bg-pro" />
        </span>
      </header>

      <ul className="flex flex-col divide-y divide-border border-t border-border">
        {rows.map((row) => {
          const it = scaled(row);
          return (
            <li key={row.key} className="flex flex-col gap-1 py-2">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-[15px]">{it.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {it.serving_description} · ח {round(it.protein_g)} · פ {round(it.carbs_g)} · ש {round(it.fat_g)}
                  </span>
                </span>
                <span className="font-num shrink-0 tabular-nums">{it.calories}</span>
              </div>
              {editing && status === "pending" && (
                <div className="fade-in flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setFactor(row.key, row.factor - STEP)}
                    disabled={row.factor <= STEP}
                    aria-label={`פחות ${it.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-2 text-xl disabled:opacity-40"
                  >
                    −
                  </button>
                  <span aria-live="polite" className="font-num min-w-12 text-center font-semibold tabular-nums">
                    ×{row.factor}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFactor(row.key, row.factor + STEP)}
                    disabled={row.factor >= MAX_FACTOR}
                    aria-label={`יותר ${it.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-2 text-xl disabled:opacity-40"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => setRows((rs) => rs.filter((r) => r.key !== row.key))}
                    disabled={rows.length === 1}
                    aria-label={`הסרת ${it.name}`}
                    className="ms-auto flex h-11 w-11 items-center justify-center rounded-full text-muted disabled:opacity-40"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                    </svg>
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {status === "pending" && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={confirm}
            disabled={pending || !messageId}
            className="h-11 flex-1 rounded-full bg-accent px-4 font-semibold text-accent-foreground disabled:opacity-50"
          >
            {pending ? "שומר…" : "הוספה ליומן"}
          </button>
          <button
            type="button"
            onClick={() => setEditing((e) => !e)}
            aria-expanded={editing}
            className="h-11 rounded-full bg-surface-2 px-4 text-sm font-medium"
          >
            {editing ? "סיום" : "עריכה"}
          </button>
          <button
            type="button"
            onClick={dismiss}
            disabled={pending || !messageId}
            className="h-11 px-2 text-sm text-muted disabled:opacity-50"
          >
            לא עכשיו
          </button>
        </div>
      )}
      {status === "logged" && (
        <p className="pop flex min-h-11 items-center justify-between gap-2 text-sm">
          <span className="font-medium text-ok">✓ נוסף ליומן</span>
          <Link href={`/?d=${proposal.date}`} className="flex min-h-11 items-center underline underline-offset-2">
            לצפייה ביום
          </Link>
        </p>
      )}
      {status === "dismissed" && <p className="text-sm text-muted">לא נרשם</p>}
    </section>
  );
}

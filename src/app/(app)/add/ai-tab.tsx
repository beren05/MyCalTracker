"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { buttonClass } from "@/components/ui";
import {
  fromDraft,
  NutrientFields,
  toDraft,
  type NutrientDraft,
} from "@/components/nutrient-fields";
import { round, sumNutrients } from "@/lib/nutrition";
import type { SaveFn } from "./add-food";

type Analysis = {
  items: {
    name: string;
    serving_description: string;
    grams: number | null;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    sugar_g: number | null;
    sodium_mg: number | null;
  }[];
  confidence: number;
  notes: string;
};

type DraftItem = {
  key: number;
  name: string;
  serving: string;
  factor: number;
  values: NutrientDraft; // shown values, already multiplied by factor
  sugar_g: number | null;
  sodium_mg: number | null;
};

const STEP = 0.5;
const MAX_FACTOR = 4;

const ANALYZE_STEPS = ["מזהה מה יש בצלחת", "מעריך גודל מנות", "מחשב קלוריות וחלבון", "בודק שמנים ורטבים נסתרים", "כמעט שם"];

/** Rotating status line with bouncing dots while Claude works. */
function AnalyzingStatus({ stage }: { stage: "upload" | "analyze" }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (stage !== "analyze") return;
    const id = setInterval(() => setStep((s) => Math.min(s + 1, ANALYZE_STEPS.length - 1)), 2600);
    return () => clearInterval(id);
  }, [stage]);
  const text = stage === "upload" ? "מעלה תמונה" : ANALYZE_STEPS[step];
  return (
    <div role="status" className="flex items-center justify-center gap-3 rounded-2xl bg-surface-2 py-3 text-sm">
      <span className="flex gap-1 text-foreground" aria-hidden>
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </span>
      <span key={text} className="fade-in">
        {text}…
      </span>
    </div>
  );
}

/** Downscale to ≤1280px JPEG so uploads are fast and the model gets a sane size. */
async function compressImage(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("לא ניתן לקרוא את התמונה"));
      el.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("דחיסה נכשלה"))), "image/jpeg", 0.82),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function scaled(d: NutrientDraft, factor: number): NutrientDraft {
  return toDraft(
    Object.fromEntries(
      Object.entries(fromDraft(d)).map(([k, v]) => [k, v * factor]),
    ) as ReturnType<typeof fromDraft>,
  );
}

function confidenceLabel(c: number) {
  return c >= 0.75 ? "ביטחון גבוה" : c >= 0.5 ? "ביטחון בינוני" : "ביטחון נמוך";
}

export function AiTab({
  save,
  saving,
  mealLabel,
  footer,
}: {
  save: SaveFn;
  saving: boolean;
  /** e.g. "ארוחת ערב", for the save button. */
  mealLabel: string;
  /** Shown under the composer (recent foods, other ways to log); hidden while reviewing. */
  footer?: ReactNode;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<"upload" | "analyze" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [result, setResult] = useState<{ confidence: number; notes: string } | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);
  const [editing, setEditing] = useState<Set<number>>(new Set());

  function choose(next: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : null);
    setPhotoPath(null);
    if (cameraRef.current) cameraRef.current.value = "";
    if (galleryRef.current) galleryRef.current.value = "";
  }

  async function analyze() {
    setError(null);
    try {
      let path = photoPath;
      if (file && !path) {
        setBusy("upload");
        const blob = await compressImage(file);
        // The user id comes from the local session (no server round trip to open the logger).
        const supabase = createClient();
        const { data: auth } = await supabase.auth.getSession();
        const uid = auth.session?.user.id;
        if (!uid) throw new Error("ההתחברות פגה. התחברו מחדש ונסו שוב.");
        path = `${uid}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await supabase
          .storage.from("food-photos")
          .upload(path, blob, { contentType: "image/jpeg" });
        if (upErr) throw new Error(`העלאה נכשלה: ${upErr.message}`);
        setPhotoPath(path);
      }

      setBusy("analyze");
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoPath: path, description }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "הניתוח נכשל");
      const analysis = json as Analysis;
      setResult({ confidence: analysis.confidence, notes: analysis.notes });
      setEditing(new Set());
      setItems(
        analysis.items.map((it, i) => ({
          key: i,
          name: it.name,
          serving: it.serving_description,
          factor: 1,
          values: toDraft(it),
          sugar_g: it.sugar_g,
          sodium_mg: it.sodium_mg,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "משהו השתבש");
    } finally {
      setBusy(null);
    }
  }

  function clear() {
    choose(null);
    setDescription("");
    setResult(null);
    setItems([]);
    setError(null);
  }

  function reset() {
    if (photoPath) void createClient().storage.from("food-photos").remove([photoPath]);
    clear();
  }

  function update(key: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  function setFactor(it: DraftItem, next: number) {
    const f = Math.min(MAX_FACTOR, Math.max(STEP, next));
    if (f !== it.factor) update(it.key, { factor: f, values: scaled(it.values, f / it.factor) });
  }

  function toggleEditing(key: number) {
    setEditing((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function saveAll() {
    const ok = await save(
      items.map((it) => {
        const n = fromDraft(it.values);
        const servingLabel = it.factor === 1 ? it.serving : `${it.serving} ×${it.factor}`;
        return {
          ...n,
          name: it.name.trim() || "פריט",
          serving_description: servingLabel,
          sugar_g: it.sugar_g == null ? null : it.sugar_g * it.factor,
          sodium_mg: it.sodium_mg == null ? null : it.sodium_mg * it.factor,
          source: photoPath ? "photo" : "manual",
          photo_path: photoPath,
          ai_confidence: result?.confidence ?? null,
        };
      }),
    );
    if (ok) {
      // The photo now belongs to the saved entries: clear the form without deleting it.
      setPhotoPath(null);
      clear();
    }
  }

  const totals = sumNutrients(items.map((it) => fromDraft(it.values)));

  if (result) {
    const unsure = result.confidence < 0.75;
    return (
      <div className="flex flex-col gap-3">
        <div className="rise flex items-center gap-3.5 rounded-3xl border border-border bg-background p-3">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="" width={72} height={72} className="h-18 w-18 shrink-0 rounded-2xl object-cover" />
          ) : null}
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-[13px] text-muted">{mealLabel} · סה״כ</p>
            <p className="text-[28px] leading-tight font-bold">
              <span className="font-num tabular-nums">{round(totals.calories).toLocaleString("he-IL")}</span>{" "}
              <span className="text-[15px] font-medium">קק״ל</span>
            </p>
            <p className="flex items-center gap-1.5 text-[13px]">
              <span aria-hidden className="h-2 w-2 rounded-full bg-pro" />
              <span className="font-num tabular-nums">{round(totals.protein_g)}</span> ג׳ חלבון
              <span className="text-muted">
                · פ {round(totals.carbs_g)} · ש {round(totals.fat_g)}
              </span>
            </p>
          </div>
        </div>

        {(unsure || result.notes) && (
          <p className="rise flex gap-2 rounded-2xl bg-surface-2 px-3 py-2.5 text-[13px] leading-relaxed" style={{ "--i": 1 } as CSSProperties}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`mt-0.5 shrink-0 ${unsure ? "text-cal" : "text-muted"}`}>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16.5v.5" />
            </svg>
            <span>
              <b className="font-semibold">{confidenceLabel(result.confidence)}.</b>
              {result.notes ? ` ${result.notes}` : " כדאי לבדוק את הכמויות."}
            </span>
          </p>
        )}

        {items.length === 0 && <p className="py-4 text-center text-muted">לא זוהה אוכל.</p>}

        {items.map((it, i) => {
          const n = fromDraft(it.values);
          const open = editing.has(it.key);
          return (
            <div
              key={it.key}
              className="rise flex flex-col gap-1 rounded-3xl border border-border bg-background px-4 py-3"
              style={{ "--i": i + 2 } as CSSProperties}
            >
              <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-1 flex-col">
                  <input
                    value={it.name}
                    onChange={(e) => update(it.key, { name: e.target.value })}
                    aria-label="שם הפריט"
                    autoComplete="off"
                    className="-mx-2 h-10 rounded-lg bg-transparent px-2 text-base font-medium outline-none focus:bg-surface-2"
                  />
                  <input
                    value={it.serving}
                    onChange={(e) => update(it.key, { serving: e.target.value })}
                    aria-label="גודל מנה"
                    autoComplete="off"
                    className="-mx-2 h-8 rounded-lg bg-transparent px-2 text-[13px] text-muted outline-none focus:bg-surface-2"
                  />
                </div>
                <div className="flex shrink-0 flex-col items-end pt-1.5">
                  <span className="font-num text-base font-semibold tabular-nums">{round(n.calories)}</span>
                  <span className="text-xs text-muted">
                    ח <span className="font-num tabular-nums">{round(n.protein_g)}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFactor(it, it.factor - STEP)}
                  disabled={it.factor <= STEP}
                  aria-label={`פחות ${it.name}`}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-2 text-xl disabled:opacity-40"
                >
                  −
                </button>
                <span aria-live="polite" className="font-num min-w-14 text-center text-[15px] font-semibold tabular-nums">
                  ×{it.factor}
                </span>
                <button
                  type="button"
                  onClick={() => setFactor(it, it.factor + STEP)}
                  disabled={it.factor >= MAX_FACTOR}
                  aria-label={`יותר ${it.name}`}
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-2 text-xl disabled:opacity-40"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => toggleEditing(it.key)}
                  aria-expanded={open}
                  className="ms-auto h-11 px-2 text-[13px] text-muted"
                >
                  {open ? "סגירה" : "עריכת ערכים"}
                </button>
                <button
                  type="button"
                  onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))}
                  aria-label={`הסרת ${it.name}`}
                  className="-me-2 flex h-11 w-11 items-center justify-center rounded-full text-muted"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                  </svg>
                </button>
              </div>

              {open && (
                <div className="fade-in pt-1">
                  <NutrientFields value={it.values} onChange={(v) => update(it.key, { values: v })} />
                </div>
              )}
            </div>
          );
        })}

        <div className="sticky bottom-0 -mx-4 flex flex-col gap-1 border-t border-border bg-surface px-4 pt-3 pb-2">
          <button
            type="button"
            disabled={saving || items.length === 0}
            onClick={saveAll}
            className={`${buttonClass} rounded-full`}
          >
            {saving ? "שומר…" : `שמירה ל${mealLabel}`}
          </button>
          <button type="button" onClick={reset} className="min-h-11 text-sm text-muted">
            התחלה מחדש
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
      <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={(e) => choose(e.target.files?.[0] ?? null)} />

      {preview && (
        <div className="pop relative overflow-hidden rounded-3xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt="התמונה שנבחרה"
            className={`max-h-64 w-full object-cover transition-[filter] duration-500 ${busy ? "saturate-50" : ""}`}
          />
          {busy && (
            // Scanning sweep while the photo is analyzed
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div className="scan-sweep absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-white/30 to-transparent" />
            </div>
          )}
          <button
            type="button"
            onClick={() => choose(null)}
            className="absolute end-2 top-2 min-h-11 rounded-full bg-black/60 px-4 text-sm text-white backdrop-blur"
          >
            הסרה
          </button>
        </div>
      )}

      <div className="flex flex-col rounded-3xl border-[1.5px] border-input bg-background transition-colors focus-within:border-foreground">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          aria-label="תיאור הארוחה"
          enterKeyHint="done"
          placeholder={preview ? "פרטים נוספים (לא חובה)…" : "למשל: 2 ביצים מקושקשות, פרוסת לחם מחמצת וקפה עם חלב"}
          className="resize-none bg-transparent px-4 pt-3.5 pb-1 text-base leading-relaxed outline-none placeholder:text-muted"
        />
        <div className="flex items-center gap-2 p-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            צילום
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="flex h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <path d="M3 16l5-5 4 4 3-3 6 6" />
            </svg>
            גלריה
          </button>
          <button
            type="button"
            disabled={busy !== null || (!file && !description.trim())}
            onClick={analyze}
            className="ms-auto h-11 rounded-full bg-accent px-5 text-[15px] font-semibold text-accent-foreground disabled:opacity-40"
          >
            {busy ? "מנתח…" : "ניתוח"}
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="pop text-sm text-danger">
          {error}
        </p>
      )}

      {busy && <AnalyzingStatus stage={busy} />}

      {footer}
    </div>
  );
}

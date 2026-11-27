"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createClient } from "@/lib/supabase/client";
import { buttonClass, inputClass, secondaryButtonClass } from "@/components/ui";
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

const FACTORS = [0.5, 1, 1.5, 2];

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
    <div className="flex items-center justify-center gap-3 rounded-xl bg-surface py-3 text-sm">
      <span className="flex gap-1 text-accent" aria-hidden>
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

export function AiTab({
  userId,
  save,
  saving,
}: {
  userId: string;
  save: SaveFn;
  saving: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState<"upload" | "analyze" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [result, setResult] = useState<{ confidence: number; notes: string } | null>(null);
  const [items, setItems] = useState<DraftItem[]>([]);

  function choose(next: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : null);
    setPhotoPath(null);
  }

  async function analyze() {
    setError(null);
    try {
      let path = photoPath;
      if (file && !path) {
        setBusy("upload");
        const blob = await compressImage(file);
        path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error: upErr } = await createClient()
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

  function reset() {
    if (photoPath) void createClient().storage.from("food-photos").remove([photoPath]);
    choose(null);
    setDescription("");
    setResult(null);
    setItems([]);
    setError(null);
  }

  function update(key: number, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  async function saveAll() {
    const ok = await save(
      items.map((it) => {
        const n = fromDraft(it.values);
        const servingLabel =
          it.factor === 1 ? it.serving : `${it.serving} ×${it.factor}`;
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
      choose(null);
      setDescription("");
      setResult(null);
      setItems([]);
    }
  }

  const totals = sumNutrients(items.map((it) => fromDraft(it.values)));

  if (result) {
    return (
      <div className="flex flex-col gap-3">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="max-h-48 w-full rounded-2xl object-cover" />
        )}
        <div className="rise rounded-xl bg-surface p-3 text-sm">
          <p>
            סה״כ <b className="tabular-nums">{round(totals.calories)}</b> קק״ל · ח {round(totals.protein_g)} · פ{" "}
            {round(totals.carbs_g)} · ש {round(totals.fat_g)}
          </p>
          <p className="text-xs text-muted">
            רמת ביטחון: {Math.round(result.confidence * 100)}%{result.notes ? ` · ${result.notes}` : ""}
          </p>
        </div>

        {items.length === 0 && <p className="text-center text-muted">לא זוהה אוכל.</p>}

        {items.map((it, i) => (
          <div
            key={it.key}
            className="rise flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3"
            style={{ "--i": i + 1 } as CSSProperties}
          >
            <div className="flex gap-2">
              <input
                value={it.name}
                onChange={(e) => update(it.key, { name: e.target.value })}
                className={`${inputClass} font-medium`}
                aria-label="שם"
              />
              <button
                type="button"
                onClick={() => setItems((p) => p.filter((x) => x.key !== it.key))}
                className="h-11 w-11 shrink-0 rounded-xl border border-border text-muted"
                aria-label="הסרה"
              >
                ✕
              </button>
            </div>
            <input
              value={it.serving}
              onChange={(e) => update(it.key, { serving: e.target.value })}
              className={`${inputClass} h-9 text-sm`}
              aria-label="מנה"
            />
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">כמות:</span>
              {FACTORS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() =>
                    update(it.key, { factor: f, values: scaled(it.values, f / it.factor) })
                  }
                  className={`rounded-full px-3 py-1 transition-all duration-300 ${it.factor === f ? "scale-105 bg-accent text-accent-foreground" : "bg-background text-muted"}`}
                >
                  ×{f}
                </button>
              ))}
            </div>
            <NutrientFields value={it.values} onChange={(v) => update(it.key, { values: v })} />
          </div>
        ))}

        <button
          type="button"
          disabled={saving || items.length === 0}
          onClick={saveAll}
          className={buttonClass}
        >
          {saving ? "שומר..." : "שמירה ליומן"}
        </button>
        <button type="button" onClick={reset} className={secondaryButtonClass}>
          ביטול והתחלה מחדש
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => choose(e.target.files?.[0] ?? null)}
      />
      {preview ? (
        <div className="pop relative overflow-hidden rounded-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt=""
            className={`max-h-72 w-full object-cover transition-[filter] duration-500 ${busy ? "saturate-50" : ""}`}
          />
          {busy && (
            // Scanning sweep while the photo is analyzed
            <div aria-hidden className="pointer-events-none absolute inset-0">
              <div
                className="absolute inset-x-0 h-1/3 bg-gradient-to-b from-transparent via-accent/35 to-transparent"
                style={{ animation: "scan 1.6s ease-in-out infinite alternate" }}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              choose(null);
              if (fileRef.current) fileRef.current.value = "";
            }}
            className="absolute end-2 top-2 rounded-full bg-black/60 px-3 py-1 text-sm text-white backdrop-blur"
          >
            הסרה
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="group flex h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border bg-surface text-muted transition-colors hover:border-accent hover:text-accent"
        >
          <span className="text-4xl transition-transform duration-300 group-hover:scale-110 group-active:scale-90">📷</span>
          צילום או בחירת תמונה
        </button>
      )}

      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        placeholder={'תיאור (לא חובה עם תמונה), למשל: "2 ביצים מקושקשות, פרוסת לחם מחמצת עם חמאה וקפה עם חלב"'}
        className="w-full rounded-xl border border-border bg-surface p-3 outline-none focus:border-accent"
      />

      {error && <p className="pop text-sm text-danger">{error}</p>}

      {busy && <AnalyzingStatus stage={busy} />}

      <button
        type="button"
        disabled={busy !== null || (!file && !description.trim())}
        onClick={analyze}
        className={buttonClass}
      >
        {busy ? "מנתח..." : "✨ ניתוח עם AI"}
      </button>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bike,
  Check,
  Droplet,
  Dumbbell,
  Flame,
  Footprints,
  Minus,
  NotebookPen,
  Pencil,
  Plus,
  Scale,
  Sofa,
  Sprout,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { completeOnboarding, saveOnboardingDraft } from "@/app/actions";
import { Milo } from "@/components/milo";
import { ageOn, type OnboardingData } from "@/lib/onboarding";
import {
  ACTIVITY_LABELS,
  ALLERGY_OPTIONS,
  DIET_OPTIONS,
  GOAL_LABELS,
  MEAL_PATTERN_LABELS,
  suggestGoals,
  waterGlasses,
} from "@/lib/nutrition";
import type { ActivityLevel, GoalType, MealPattern } from "@/lib/types";

type Draft = {
  [K in keyof OnboardingData]: OnboardingData[K] | null;
};

const STEPS = ["welcome", "personal", "body", "measures", "goal", "activity", "diet", "meals", "review"] as const;
type StepId = (typeof STEPS)[number];
const REVIEW = STEPS.indexOf("review");
const STORAGE_KEY = "mycal.onboarding.v1";
const ease = [0.22, 1, 0.36, 1] as const;

const GOALS: { id: GoalType; icon: LucideIcon; hint: string }[] = [
  { id: "maintain", icon: Scale, hint: "להישאר באותו משקל ולאכול בצורה מאוזנת" },
  { id: "lose", icon: TrendingDown, hint: "ירידה הדרגתית, בקצב מתון" },
  { id: "gain", icon: TrendingUp, hint: "עלייה במשקל או במסת שריר" },
  { id: "habits", icon: Sprout, hint: "בלי יעד משקל, רק לאכול טוב יותר" },
  { id: "track", icon: NotebookPen, hint: "לדעת מה אני אוכל/ת, בלי מטרה מוגדרת" },
];

const ACTIVITIES: { id: ActivityLevel; icon: LucideIcon; label: string; hint: string }[] = [
  { id: "sedentary", icon: Sofa, label: "כמעט ללא פעילות", hint: "עבודה בישיבה, מעט הליכה" },
  { id: "light", icon: Footprints, label: "פעילות קלה", hint: "הליכות או 1–3 אימונים בשבוע" },
  { id: "moderate", icon: Bike, label: "פעילות מתונה", hint: "3–5 אימונים בשבוע" },
  { id: "active", icon: Dumbbell, label: "פעילות גבוהה", hint: "6–7 אימונים בשבוע" },
  { id: "very_active", icon: Flame, label: "פעילות אינטנסיבית מאוד", hint: "עבודה פיזית ואימונים" },
];

const TARGET_FIELDS = [
  { key: "goal_calories", label: "קלוריות", unit: "קק״ל" },
  { key: "goal_protein_g", label: "חלבון", unit: "ג׳" },
  { key: "goal_carbs_g", label: "פחמימות", unit: "ג׳" },
  { key: "goal_fat_g", label: "שומן", unit: "ג׳" },
  { key: "goal_fiber_g", label: "סיבים", unit: "ג׳" },
] as const;
type TargetKey = (typeof TARGET_FIELDS)[number]["key"];

const RELEVANT: (keyof Draft)[] = ["birth_date", "sex", "height_cm", "weight_kg", "goal_type", "activity_level"];

function tap() {
  // Subtle haptic feedback where supported (Android; iOS Safari ignores it).
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(8);
}

function isoDaysAgo(years: number) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/** What blocks "continue" on a step (Hebrew), or null when it's fine. */
function validate(step: StepId, d: Draft): string | null {
  switch (step) {
    case "personal": {
      if (!d.display_name?.trim()) return "איך לקרוא לך?";
      if (!d.birth_date) return "בחרו תאריך לידה";
      const age = ageOn(d.birth_date);
      if (Number.isNaN(age) || age > 110) return "בדקו את תאריך הלידה";
      if (age < 13) return "האפליקציה מיועדת לגילאי 13 ומעלה";
      return null;
    }
    case "measures":
      if (d.height_cm == null || d.height_cm < 120 || d.height_cm > 230) return "גובה בין 120 ל-230 ס״מ";
      if (d.weight_kg == null || d.weight_kg < 30 || d.weight_kg > 300) return "משקל בין 30 ל-300 ק״ג";
      return null;
    case "goal":
      return d.goal_type ? null : "בחרו מטרה";
    case "activity":
      return d.activity_level ? null : "בחרו את רמת הפעילות הקרובה ביותר";
    default:
      return null;
  }
}

export function OnboardingWizard({
  editing,
  profile,
  resumeStep,
  draft: savedDraft,
}: {
  editing: boolean;
  profile: Draft;
  resumeStep: number | null;
  draft: unknown;
}) {
  const router = useRouter();
  const reduce = useReducedMotion();

  // Resume: server draft over profile values; the browser copy (newest) is
  // applied after mount, since the server render can't read localStorage.
  const [data, setData] = useState<Draft>(() => {
    const server = (savedDraft && typeof savedDraft === "object" ? savedDraft : {}) as Partial<Draft>;
    return { ...profile, ...server };
  });
  const [restored, setRestored] = useState(0); // remounts number fields after restoring
  useEffect(() => {
    if (editing) return;
    try {
      const local = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<Draft> | null;
      if (local && typeof local === "object") {
        // Restoring browser-only state after mount.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setData((d) => ({ ...d, ...local }));
        setRestored((n) => n + 1);
      }
    } catch {}
  }, [editing]);
  const [index, setIndex] = useState(() => (editing ? REVIEW : Math.min(Math.max(resumeStep ?? 0, 0), REVIEW)));
  const [direction, setDirection] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [backToReview, setBackToReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [targetsTouched, setTargetsTouched] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const step = STEPS[index];

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setData((d) => ({ ...d, [key]: value }));
    setError(null);
  };

  // Keep a browser copy of unfinished answers (backs up the server draft).
  useEffect(() => {
    if (editing || done) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {}
  }, [data, editing, done]);

  // Focus the step's heading after each transition (screen readers, keyboard).
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [index]);

  // ── Estimated targets ─────────────────────────────────────────────────
  const age = data.birth_date ? ageOn(data.birth_date) : null;
  const suggestion = useMemo(
    () =>
      suggestGoals({
        sex: data.sex ?? null,
        age,
        height_cm: data.height_cm,
        weight_kg: data.weight_kg,
        activity_level: data.activity_level ?? null,
        goal_type: data.goal_type ?? null,
      }),
    [data.sex, age, data.height_cm, data.weight_kg, data.activity_level, data.goal_type],
  );
  // Editing: keep the user's existing targets unless something they depend on changed.
  const relevantChanged = RELEVANT.some((k) => data[k] !== profile[k]);
  const useSuggestion = !targetsTouched && suggestion && (!editing || relevantChanged || profile.goal_calories == null);
  const targets: Record<TargetKey, number | null> = useSuggestion
    ? {
        goal_calories: suggestion.calories,
        goal_protein_g: suggestion.protein_g,
        goal_carbs_g: suggestion.carbs_g,
        goal_fat_g: suggestion.fat_g,
        goal_fiber_g: suggestion.fiber_g,
      }
    : {
        goal_calories: data.goal_calories,
        goal_protein_g: data.goal_protein_g,
        goal_carbs_g: data.goal_carbs_g,
        goal_fat_g: data.goal_fat_g,
        goal_fiber_g: data.goal_fiber_g,
      };
  const targetsChangedOnEdit =
    editing && useSuggestion && profile.goal_calories != null && profile.goal_calories !== suggestion?.calories;

  function go(to: number) {
    setDirection(to > index ? 1 : -1);
    setIndex(to);
    setError(null);
  }

  function next() {
    const problem = validate(step, data);
    if (problem) {
      setError(problem);
      return;
    }
    const to = backToReview ? REVIEW : index + 1;
    if (backToReview) setBackToReview(false);
    go(to);
    // Autosave progress (best effort; the browser copy covers failures).
    if (!editing) void saveOnboardingDraft(to, data).catch(() => {});
  }

  function back() {
    if (backToReview) {
      setBackToReview(false);
      go(REVIEW);
    } else if (index > 0) go(index - 1);
  }

  function editSection(s: StepId) {
    setBackToReview(true);
    go(STEPS.indexOf(s));
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    const payload = {
      display_name: data.display_name?.trim() ?? "",
      birth_date: data.birth_date,
      sex: data.sex ?? null,
      height_cm: data.height_cm,
      weight_kg: data.weight_kg,
      goal_type: data.goal_type,
      activity_level: data.activity_level,
      diet_preferences: data.diet_preferences ?? [],
      allergies: data.allergies ?? [],
      avoided_foods: data.avoided_foods?.trim() || null,
      meals_per_day: data.meals_per_day ?? null,
      meal_pattern: data.meal_pattern ?? null,
      liked_foods: data.liked_foods?.trim() || null,
      ...targets,
    };
    let result: Awaited<ReturnType<typeof completeOnboarding>>;
    try {
      result = await completeOnboarding(payload);
    } catch {
      result = { error: "אין חיבור כרגע. הפרטים שמורים כאן, נסו שוב." };
    }
    setSaving(false);
    if (result?.error) {
      setSaveError(result.error);
      return;
    }
    try {
      localStorage.removeItem(STORAGE_KEY);
      sessionStorage.setItem("mycal.welcome", editing ? "updated" : "new");
    } catch {}
    setDone(true);
    setTimeout(() => router.replace(editing ? "/settings" : "/"), reduce ? 200 : 1100);
  }

  const optional = step === "body" || step === "diet" || step === "meals";
  const counted = index > 0 && step !== "review";

  return (
    <div className="flex flex-1 flex-col">
      {/* Top bar: back + progress */}
      <div className="flex h-12 items-center gap-3">
        {index > 0 && !done ? (
          <button
            type="button"
            onClick={back}
            aria-label="חזרה"
            className="-ms-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted"
          >
            <ArrowRight size={22} aria-hidden />
          </button>
        ) : (
          <span className="h-11 w-9 shrink-0" />
        )}
        <div
          role="progressbar"
          aria-label="התקדמות"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={index + 1}
          aria-valuetext={`שלב ${index + 1} מתוך ${STEPS.length}`}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2"
        >
          <motion.div
            className="h-full rounded-full bg-accent"
            initial={false}
            animate={{ width: `${((done ? STEPS.length : index + 1) / STEPS.length) * 100}%` }}
            transition={reduce ? { duration: 0 } : { duration: 0.45, ease }}
          />
        </div>
        <span className="w-14 shrink-0 text-end text-xs text-muted tabular-nums">
          {index + 1}/{STEPS.length}
        </span>
      </div>

      <AnimatePresence mode="wait" initial={false} custom={direction}>
        <motion.section
          key={done ? "done" : step}
          custom={direction}
          initial={reduce ? false : { opacity: 0, x: -28 * direction }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: 28 * direction }}
          transition={{ duration: reduce ? 0 : 0.28, ease }}
          className="flex flex-1 flex-col gap-6 pt-6"
          aria-labelledby="step-title"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && step !== "review") {
              e.preventDefault();
              next();
            }
          }}
        >
          {done ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="status">
              <motion.div initial={reduce ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4, ease }}>
                <Milo mood="happy" size={104} />
              </motion.div>
              <h1 id="step-title" className="font-display text-[26px] font-medium">
                {editing ? "הפרטים עודכנו" : `הכול מוכן${data.display_name ? `, ${data.display_name}` : ""}`}
              </h1>
              <p className="text-muted">{editing ? "חוזרים לפרופיל…" : "מעבירים אותך למסך הבית…"}</p>
            </div>
          ) : (
            <StepBody
              key={restored}
              step={step}
              data={data}
              set={set}
              age={age}
              headingRef={headingRef}
              suggestion={suggestion}
              targets={targets}
              targetsChangedOnEdit={!!targetsChangedOnEdit}
              setTarget={(k, v) => {
                // First manual change: start from the values shown, then edit.
                if (!targetsTouched) {
                  setData((d) => ({ ...d, ...targets, [k]: v }));
                  setTargetsTouched(true);
                } else set(k, v);
              }}
              editSection={editSection}
            />
          )}
        </motion.section>
      </AnimatePresence>

      {!done && (
        <div className="sticky bottom-0 mt-6 flex flex-col gap-2 bg-background pt-3">
          {(error || saveError) && (
            <p role="alert" className="text-center text-sm text-danger">
              {error ?? saveError}
            </p>
          )}
          {step === "review" ? (
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="h-13 rounded-full bg-accent text-[17px] font-semibold text-accent-foreground transition-opacity disabled:opacity-60"
            >
              {saving ? "שומר…" : saveError ? "לנסות שוב" : "שמירת הפרופיל"}
            </button>
          ) : (
            <button
              type="button"
              onClick={next}
              className="h-13 rounded-full bg-accent text-[17px] font-semibold text-accent-foreground"
            >
              {step === "welcome" ? "בואו נתחיל" : backToReview ? "חזרה לסיכום" : "המשך"}
            </button>
          )}
          {optional && !backToReview && (
            <button type="button" onClick={() => go(index + 1)} className="min-h-11 text-[15px] text-muted">
              דילוג על השלב
            </button>
          )}
          {counted && !optional && <span className="min-h-11" aria-hidden />}
        </div>
      )}
    </div>
  );
}

// ── Step bodies ─────────────────────────────────────────────────────────

function StepHeader({
  title,
  text,
  headingRef,
  optional,
}: {
  title: string;
  text: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  optional?: boolean;
}) {
  return (
    <header className="flex flex-col gap-2">
      {optional && <span className="text-sm text-muted">לא חובה</span>}
      <h1 id="step-title" ref={headingRef} tabIndex={-1} className="font-display text-[26px] leading-tight font-medium text-balance outline-none">
        {title}
      </h1>
      <p className="text-[16px] leading-relaxed text-muted">{text}</p>
    </header>
  );
}

function StepBody({
  step,
  data,
  set,
  age,
  headingRef,
  suggestion,
  targets,
  targetsChangedOnEdit,
  setTarget,
  editSection,
}: {
  step: StepId;
  data: Draft;
  set: <K extends keyof Draft>(key: K, value: Draft[K]) => void;
  age: number | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  suggestion: ReturnType<typeof suggestGoals>;
  targets: Record<TargetKey, number | null>;
  targetsChangedOnEdit: boolean;
  setTarget: (k: TargetKey, v: number | null) => void;
  editSection: (s: StepId) => void;
}) {
  switch (step) {
    case "welcome":
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
          <Milo mood="welcome" size={112} />
          <div className="flex flex-col gap-2">
            <h1 id="step-title" ref={headingRef} tabIndex={-1} className="font-display text-[28px] font-medium outline-none">
              בואו נכיר קצת יותר
            </h1>
            <p className="text-[17px] leading-relaxed text-muted">כמה פרטים קטנים יעזרו לנו להתאים את החוויה אליך.</p>
          </div>
          <p className="text-sm text-muted">כ-2 דקות · אפשר לדלג על שאלות שאינן חובה</p>
        </div>
      );

    case "personal":
      return (
        <>
          <StepHeader title="קצת עליך" text="השם יופיע בברכה במסך הבית, והגיל עוזר להעריך את צריכת האנרגיה." headingRef={headingRef} />
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">שם פרטי</span>
            <input
              value={data.display_name ?? ""}
              onChange={(e) => set("display_name", e.target.value)}
              autoComplete="given-name"
              enterKeyHint="next"
              maxLength={40}
              className="h-13 rounded-2xl border border-input bg-surface px-4 text-[17px] outline-none focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">תאריך לידה</span>
            <input
              type="date"
              value={data.birth_date ?? ""}
              onChange={(e) => set("birth_date", e.target.value || null)}
              min={isoDaysAgo(110)}
              max={isoDaysAgo(13)}
              className="h-13 rounded-2xl border border-input bg-surface px-4 text-[17px] outline-none focus:border-accent"
            />
            {age != null && age >= 13 && age <= 110 && (
              <span className="text-sm text-muted">
                גיל <span className="font-num tabular-nums">{age}</span>
              </span>
            )}
          </label>
        </>
      );

    case "body":
      return (
        <>
          <StepHeader
            title="נתון פיזיולוגי לחישוב"
            text="נוסחת הערכת האנרגיה מבחינה בין גוף זכרי לנקבי, כי קצב חילוף החומרים שונה. אם לא תציינו, נשתמש בהערכה ניטרלית, וגם אותה אפשר לכוונן ידנית."
            headingRef={headingRef}
            optional
          />
          <div role="radiogroup" aria-label="נתון לחישוב" className="flex flex-col gap-3">
            {[
              { id: "female", label: "נקבה" },
              { id: "male", label: "זכר" },
              { id: null, label: "מעדיף/ה לא לציין" },
            ].map((o) => (
              <OptionCard
                key={String(o.id)}
                selected={(data.sex ?? null) === o.id}
                onSelect={() => set("sex", o.id as Draft["sex"])}
                label={o.label}
              />
            ))}
          </div>
        </>
      );

    case "measures":
      return (
        <>
          <StepHeader title="גובה ומשקל" text="לצורך הערכת האנרגיה בלבד. אפשר לעדכן בכל זמן." headingRef={headingRef} />
          <NumberField label="גובה" unit="ס״מ" value={data.height_cm} onChange={(v) => set("height_cm", v)} min={120} max={230} step={1} fallback={170} />
          <NumberField label="משקל נוכחי" unit="ק״ג" value={data.weight_kg} onChange={(v) => set("weight_kg", v)} min={30} max={300} step={0.5} fallback={70} decimal />
        </>
      );

    case "goal":
      return (
        <>
          <StepHeader title="מה המטרה העיקרית שלך?" text="אין תשובה נכונה. אפשר לשנות את זה מתי שרוצים." headingRef={headingRef} />
          <div role="radiogroup" aria-label="מטרה" className="flex flex-col gap-3">
            {GOALS.map((g) => (
              <OptionCard key={g.id} selected={data.goal_type === g.id} onSelect={() => set("goal_type", g.id)} label={GOAL_LABELS[g.id]} hint={g.hint} icon={g.icon} />
            ))}
          </div>
          {data.goal_type === "lose" && age != null && age < 18 && (
            <p className="rounded-2xl bg-surface-2/70 p-3 text-sm leading-relaxed">מתחת לגיל 18 לא נגדיר גירעון קלורי. נתמקד בתזונה מאוזנת ובהרגלים טובים.</p>
          )}
        </>
      );

    case "activity":
      return (
        <>
          <StepHeader title="כמה את/ה פעיל/ה בדרך כלל?" text="הערכה גסה מספיקה. בוחרים את מה שהכי קרוב לשבוע רגיל." headingRef={headingRef} />
          <div role="radiogroup" aria-label="רמת פעילות" className="flex flex-col gap-3">
            {ACTIVITIES.map((a) => (
              <OptionCard key={a.id} selected={data.activity_level === a.id} onSelect={() => set("activity_level", a.id)} label={a.label} hint={a.hint} icon={a.icon} />
            ))}
          </div>
        </>
      );

    case "diet": {
      const prefs = data.diet_preferences ?? [];
      const allergies = data.allergies ?? [];
      return (
        <>
          <StepHeader title="העדפות תזונה" text="כדי שההצעות והטיפים יתאימו לך. אפשר לבחור כמה." headingRef={headingRef} optional />
          <ChipGroup
            label="סגנון תזונה"
            options={DIET_OPTIONS}
            selected={prefs}
            onToggle={(id) => {
              if (id === "none") set("diet_preferences", prefs.includes("none") ? [] : ["none"]);
              else set("diet_preferences", toggle(prefs.filter((p) => p !== "none"), id));
            }}
          />
          <ChipGroup label="אלרגיות" options={ALLERGY_OPTIONS} selected={allergies} onToggle={(id) => set("allergies", toggle(allergies, id))} />
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">מאכלים שאת/ה לא אוכל/ת</span>
            <textarea
              value={data.avoided_foods ?? ""}
              onChange={(e) => set("avoided_foods", e.target.value || null)}
              rows={2}
              maxLength={300}
              placeholder="למשל: פטריות, כוסברה"
              className="resize-none rounded-2xl border border-input bg-surface p-3 text-[16px] outline-none focus:border-accent"
            />
          </label>
        </>
      );
    }

    case "meals":
      return (
        <>
          <StepHeader title="איך נראה יום אכילה אצלך?" text="שאלות קלות, רק כדי שמילו יכיר את השגרה שלך." headingRef={headingRef} optional />
          <div className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">כמה ארוחות ביום, בערך?</span>
            <div className="flex items-center gap-3">
              <StepButton label="פחות" onClick={() => set("meals_per_day", Math.max(1, (data.meals_per_day ?? 3) - 1))} icon={Minus} />
              <span className="font-display w-16 text-center text-3xl font-medium tabular-nums" aria-live="polite">
                {data.meals_per_day ?? "–"}
              </span>
              <StepButton label="יותר" onClick={() => set("meals_per_day", Math.min(8, (data.meals_per_day ?? 3) + 1))} icon={Plus} />
            </div>
          </div>
          <div role="radiogroup" aria-label="מבנה ארוחות" className="flex flex-wrap gap-2">
            {(Object.keys(MEAL_PATTERN_LABELS) as MealPattern[]).map((p) => (
              <Chip key={p} selected={data.meal_pattern === p} onClick={() => set("meal_pattern", data.meal_pattern === p ? null : p)} role="radio">
                {MEAL_PATTERN_LABELS[p]}
              </Chip>
            ))}
          </div>
          <label className="flex flex-col gap-2">
            <span className="text-[15px] font-medium">מאכלים שאת/ה אוהב/ת</span>
            <textarea
              value={data.liked_foods ?? ""}
              onChange={(e) => set("liked_foods", e.target.value || null)}
              rows={2}
              maxLength={300}
              placeholder="למשל: שקשוקה, סלט עם טחינה, יוגורט"
              className="resize-none rounded-2xl border border-input bg-surface p-3 text-[16px] outline-none focus:border-accent"
            />
          </label>
        </>
      );

    case "review": {
      const prefs = (data.diet_preferences ?? []).map((id) => DIET_OPTIONS.find((o) => o.id === id)?.label ?? id);
      const allergies = (data.allergies ?? []).map((id) => ALLERGY_OPTIONS.find((o) => o.id === id)?.label ?? id);
      return (
        <>
          <div className="flex items-center gap-3">
            <Milo mood="happy" size={52} />
            <h1 id="step-title" ref={headingRef} tabIndex={-1} className="font-display text-[26px] leading-tight font-medium outline-none">
              הפרופיל שלך מוכן
            </h1>
          </div>
          <p className="-mt-3 text-[16px] leading-relaxed text-muted">הנה הפרטים שהגדרנו. אפשר לשנות אותם בכל שלב בהגדרות.</p>

          <dl className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
            <Row label="שם וגיל" value={`${data.display_name ?? ""}${age != null ? `, ${age}` : ""}`} onEdit={() => editSection("personal")} />
            <Row label="נתון לחישוב" value={data.sex === "male" ? "זכר" : data.sex === "female" ? "נקבה" : "לא צוין (הערכה ניטרלית)"} onEdit={() => editSection("body")} />
            <Row label="גובה ומשקל" value={`${data.height_cm ?? "–"} ס״מ · ${data.weight_kg ?? "–"} ק״ג`} onEdit={() => editSection("measures")} />
            <Row label="מטרה" value={data.goal_type ? GOAL_LABELS[data.goal_type] : "–"} onEdit={() => editSection("goal")} />
            <Row label="פעילות" value={data.activity_level ? ACTIVITY_LABELS[data.activity_level] : "–"} onEdit={() => editSection("activity")} />
            <Row
              label="תזונה ואלרגיות"
              value={[prefs.join(", ") || "ללא העדפה", allergies.length ? `אלרגיות: ${allergies.join(", ")}` : null].filter(Boolean).join(" · ")}
              onEdit={() => editSection("diet")}
            />
            <Row
              label="ארוחות"
              value={[data.meals_per_day ? `${data.meals_per_day} ביום` : null, data.meal_pattern ? MEAL_PATTERN_LABELS[data.meal_pattern] : null].filter(Boolean).join(" · ") || "לא צוין"}
              onEdit={() => editSection("meals")}
            />
          </dl>

          <section aria-labelledby="targets-title" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-col gap-1">
              <h2 id="targets-title" className="font-display text-lg font-medium">
                יעדים יומיים משוערים
              </h2>
              <p className="text-sm leading-relaxed text-muted">
                {suggestion
                  ? "הערכה לפי הנוסחה של Mifflin-St Jeor ורמת הפעילות, לא ייעוץ רפואי. אפשר לשנות כל מספר."
                  : "חסרים פרטים לחישוב, אז לא הגדרנו יעדים. אפשר להזין ידנית או להשלים אחר כך."}
              </p>
              {targetsChangedOnEdit && (
                <p className="text-sm text-accent">בעקבות השינויים בפרטים, היעדים המשוערים עודכנו.</p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TARGET_FIELDS.map((f) => (
                <label key={f.key} className="flex flex-col gap-1 rounded-xl bg-surface-2/60 p-3">
                  <span className="text-sm text-muted">{f.label}</span>
                  <span className="flex items-baseline gap-1">
                    <input
                      inputMode="numeric"
                      value={targets[f.key] ?? ""}
                      onChange={(e) => {
                        const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                        setTarget(f.key, Number.isFinite(n) ? n : null);
                      }}
                      aria-label={`${f.label} (${f.unit})`}
                      className="font-num w-full min-w-0 bg-transparent text-xl font-medium tabular-nums outline-none"
                    />
                    <span className="shrink-0 text-sm text-muted">{f.unit}</span>
                  </span>
                </label>
              ))}
              <div className="flex flex-col gap-1 rounded-xl bg-surface-2/60 p-3">
                <span className="flex items-center gap-1 text-sm text-muted">
                  <Droplet size={14} aria-hidden /> שתייה
                </span>
                <span className="text-xl font-medium">
                  <span className="font-num tabular-nums">~{waterGlasses(data.weight_kg)}</span> <span className="text-sm text-muted">כוסות</span>
                </span>
              </div>
            </div>
          </section>
        </>
      );
    }
  }
}

// ── Controls ────────────────────────────────────────────────────────────

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function OptionCard({
  selected,
  onSelect,
  label,
  hint,
  icon: Icon,
}: {
  selected: boolean;
  onSelect: () => void;
  label: string;
  hint?: string;
  icon?: LucideIcon;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => {
        tap();
        onSelect();
      }}
      className={`flex min-h-16 items-center gap-3 rounded-2xl border px-4 py-3 text-start transition-colors duration-200 ${
        selected ? "border-accent bg-accent/8" : "border-border bg-surface"
      }`}
    >
      {Icon && (
        <span
          aria-hidden
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
            selected ? "bg-accent text-accent-foreground" : "bg-surface-2 text-muted"
          }`}
        >
          <Icon size={20} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[16px] font-medium">{label}</span>
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
          selected ? "border-accent bg-accent text-accent-foreground" : "border-input"
        }`}
      >
        {selected && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  );
}

function Chip({
  selected,
  onClick,
  children,
  role = "checkbox",
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  role?: "checkbox" | "radio";
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      onClick={() => {
        tap();
        onClick();
      }}
      className={`flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[15px] transition-colors duration-200 ${
        selected ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface"
      }`}
    >
      {selected && <Check size={14} strokeWidth={3} aria-hidden />}
      {children}
    </button>
  );
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { id: string; label: string }[];
  selected: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[15px] font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <Chip key={o.id} selected={selected.includes(o.id)} onClick={() => onToggle(o.id)}>
            {o.label}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

function StepButton({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: LucideIcon }) {
  return (
    <button
      type="button"
      onClick={() => {
        tap();
        onClick();
      }}
      aria-label={label}
      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-2"
    >
      <Icon size={20} aria-hidden />
    </button>
  );
}

/** Typed value plus −/+ steppers; units always visible. */
function NumberField({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  fallback,
  decimal,
}: {
  label: string;
  unit: string;
  value: number | null;
  onChange: (v: number | null) => void;
  min: number;
  max: number;
  step: number;
  fallback: number;
  decimal?: boolean;
}) {
  const [text, setText] = useState(value != null ? String(value) : "");
  const nudge = (delta: number) => {
    const next = Math.min(max, Math.max(min, Math.round(((value ?? fallback) + delta) * 10) / 10));
    setText(String(next));
    onChange(next);
  };
  const outOfRange = value != null && (value < min || value > max);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[15px] font-medium" id={`${label}-label`}>
        {label}
      </span>
      <div className="flex items-center gap-3">
        <StepButton label={`פחות ${label}`} onClick={() => nudge(-step)} icon={Minus} />
        <label className="flex h-14 flex-1 items-baseline justify-center gap-1.5 rounded-2xl border border-input bg-surface px-3 pt-3 focus-within:border-accent">
          <input
            value={text}
            onChange={(e) => {
              const raw = e.target.value.replace(",", ".").replace(decimal ? /[^\d.]/g : /\D/g, "");
              setText(raw);
              const n = parseFloat(raw);
              onChange(Number.isFinite(n) ? n : null);
            }}
            inputMode={decimal ? "decimal" : "numeric"}
            enterKeyHint="next"
            aria-labelledby={`${label}-label`}
            aria-invalid={outOfRange}
            placeholder={String(fallback)}
            className="font-num w-24 min-w-0 bg-transparent text-center text-2xl font-medium tabular-nums outline-none placeholder:text-faint"
          />
          <span className="text-[15px] text-muted">{unit}</span>
        </label>
        <StepButton label={`יותר ${label}`} onClick={() => nudge(step)} icon={Plus} />
      </div>
      {outOfRange && (
        <span className="text-sm text-danger">
          {label} בין {min} ל-{max} {unit}
        </span>
      )}
    </div>
  );
}

function Row({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-3 px-4 py-2">
      <div className="min-w-0 flex-1 py-1">
        <dt className="text-sm text-muted">{label}</dt>
        <dd className="truncate text-[15px]">{value}</dd>
      </div>
      <button
        type="button"
        onClick={onEdit}
        aria-label={`עריכה: ${label}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-accent"
      >
        <Pencil size={18} aria-hidden />
      </button>
    </div>
  );
}

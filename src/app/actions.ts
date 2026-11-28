"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_TZ, getProfile, getUserId, TZ_COOKIE } from "@/lib/data";
import { addDays, isIsoDate, todayIn } from "@/lib/dates";
import { fetchHevyWorkouts, HevyError } from "@/lib/hevy";
import { ProposalItemSchema } from "@/lib/coach-log";
import { ONBOARDING_COOKIE, OnboardingSchema, PROFILE_SETUP_VERSION, ageOn } from "@/lib/onboarding";
import type { FoodProposal } from "@/lib/types";

export type ActionResult = { error?: string; message?: string } | undefined;

/**
 * Pages are kept in the browser's client cache for a few minutes (see
 * `staleTimes` in next.config.ts), so every mutation must purge it.
 */
function invalidate() {
  revalidatePath("/", "layout");
}

const nonNeg = z.coerce.number().finite().min(0);
const optNonNeg = z
  .union([z.literal(""), z.null(), z.undefined(), nonNeg])
  .transform((v) => (v === "" || v == null ? null : Number(v)));

const EntrySchema = z.object({
  /** Client-made id: makes saving idempotent (a retry or double tap can't duplicate). */
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(200),
  serving_description: z.string().trim().max(200).nullish(),
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  source: z.enum(["photo", "manual", "database", "barcode"]),
  calories: nonNeg,
  protein_g: nonNeg,
  carbs_g: nonNeg,
  fat_g: nonNeg,
  fiber_g: nonNeg,
  sugar_g: optNonNeg,
  sodium_mg: optNonNeg,
  photo_path: z.string().max(300).nullish(),
  ai_confidence: z.number().min(0).max(1).nullish(),
});

async function guessToday() {
  const tz = (await cookies()).get(TZ_COOKIE)?.value ?? DEFAULT_TZ;
  try {
    return todayIn(tz);
  } catch {
    return todayIn(DEFAULT_TZ);
  }
}

/**
 * Adds one or more food entries to the given day.
 * Kept to a single database round trip; `invalidate()` makes the next visit
 * to any page (e.g. the dashboard the caller navigates to) fetch fresh data.
 */
export async function addEntries(
  date: string,
  entries: unknown[],
): Promise<ActionResult> {
  const [userId, today] = await Promise.all([getUserId(), guessToday()]);
  const parsed = z.array(EntrySchema).min(1).safeParse(entries);
  if (!parsed.success) return { error: "נתונים לא תקינים" };

  // The page already resolved the day; allow one day of slack for timezone guesses.
  const logDate = isIsoDate(date) && date <= addDays(today, 1) ? date : today;

  for (const e of parsed.data) {
    if (e.photo_path && !e.photo_path.startsWith(`${userId}/`)) {
      return { error: "נתיב תמונה לא תקין" };
    }
  }

  const supabase = await createClient();
  const { error } = await supabase.from("food_entries").insert(
    parsed.data.map((e) => ({
      ...e,
      user_id: userId,
      log_date: logDate,
      // Past days: keep entries in order but on that day.
      eaten_at: logDate === today ? new Date().toISOString() : `${logDate}T12:00:00Z`,
    })),
  );
  // 23505 = duplicate key: an earlier attempt with the same client ids already saved them.
  if (error && error.code !== "23505") return { error: "לא הצלחנו לשמור. בדקו את החיבור ונסו שוב." };
  invalidate();
  return { message: "נשמר" };
}

/** Saves edited values for one entry (no redirect: the UI already moved on). */
export async function updateEntryValues(id: string, values: unknown): Promise<ActionResult> {
  if (!z.uuid().safeParse(id).success) return { error: "פריט לא נמצא" };
  const parsed = EntrySchema.pick({
    name: true,
    serving_description: true,
    meal: true,
    calories: true,
    protein_g: true,
    carbs_g: true,
    fat_g: true,
    fiber_g: true,
  }).safeParse(values);
  if (!parsed.success) return { error: "בדקו את הערכים" };
  const supabase = await createClient();
  const { error } = await supabase.from("food_entries").update(parsed.data).eq("id", id);
  if (error) return { error: "לא הצלחנו לשמור את השינוי. נסו שוב." };
  invalidate();
  return undefined;
}

export async function deleteEntry(id: string, back?: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_entries")
    .delete()
    .eq("id", id)
    .select("photo_path")
    .maybeSingle();
  if (error) return { error: "לא הצלחנו למחוק. נסו שוב." };
  if (data?.photo_path) {
    const path = data.photo_path;
    after(() => supabase.storage.from("food-photos").remove([path])); // don't block the UI
  }
  invalidate();
  if (back) redirect(back.startsWith("/") ? back : "/");
  return undefined;
}

const optInt = z
  .union([z.literal(""), z.coerce.number().finite().min(0)])
  .transform((v) => (v === "" ? null : Math.round(Number(v))));
const optNum = z
  .union([z.literal(""), z.coerce.number().finite().min(0)])
  .transform((v) => (v === "" ? null : Number(v)));
const optEnum = <T extends [string, ...string[]]>(values: T) =>
  z.union([z.literal(""), z.enum(values)]).transform((v) => (v === "" ? null : v));

const ProfileSchema = z.object({
  display_name: z.string().trim().max(80).transform((v) => v || null),
  sex: optEnum(["male", "female"]),
  birth_date: z.union([z.literal(""), z.iso.date()]).transform((v) => v || null),
  height_cm: optNum,
  weight_kg: optNum,
  activity_level: optEnum(["sedentary", "light", "moderate", "active", "very_active"]),
  goal_type: optEnum(["lose", "maintain", "gain", "habits", "track"]),
  goal_calories: optInt,
  goal_protein_g: optInt,
  goal_carbs_g: optInt,
  goal_fat_g: optInt,
  goal_fiber_g: optInt,
  timezone: z.string().trim().min(1).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }),
});

export async function saveProfile(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const userId = await getUserId();
  const parsed = ProfileSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "בדוק/י את הערכים בטופס" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", userId);
  if (error) return { error: error.message };
  (await cookies()).set(TZ_COOKIE, parsed.data.timezone, {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax",
  });

  // Keep today's weight in the daily log too, for the weight chart.
  if (parsed.data.weight_kg != null) {
    await supabase.from("daily_metrics").upsert(
      {
        user_id: userId,
        date: todayIn(parsed.data.timezone),
        weight_kg: parsed.data.weight_kg,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,date" },
    );
  }

  invalidate();
  return { message: "נשמר" };
}

export async function logWeight(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const [userId, profile] = await Promise.all([getUserId(), getProfile()]);
  const weight = z.coerce.number().min(20).max(400).safeParse(formData.get("weight_kg"));
  if (!weight.success) return { error: "משקל לא תקין" };
  const date = String(formData.get("date") ?? "");
  const today = todayIn(profile.timezone);
  const day = isIsoDate(date) && date <= today ? date : today;

  const supabase = await createClient();
  const [{ error }] = await Promise.all([
    supabase.from("daily_metrics").upsert(
      { user_id: userId, date: day, weight_kg: weight.data, updated_at: new Date().toISOString() },
      { onConflict: "user_id,date" },
    ),
    day === today
      ? supabase.from("profiles").update({ weight_kg: weight.data }).eq("id", userId)
      : null,
  ]);
  if (error) return { error: error.message };
  invalidate();
  return { message: "נשמר" };
}

export async function saveHevyKey(
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const userId = await getUserId();
  const key = String(formData.get("hevy_api_key") ?? "").trim();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ hevy_api_key: key || null, hevy_last_sync: null })
    .eq("id", userId);
  if (error) return { error: error.message };
  if (!key) {
    invalidate();
    return { message: "החיבור ל-Hevy הוסר" };
  }
  return syncHevy();
}

export async function syncHevy(): Promise<ActionResult> {
  const userId = await getUserId();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("hevy_api_key, hevy_last_sync, timezone")
    .eq("id", userId)
    .single();
  if (!profile?.hevy_api_key) return { error: "לא הוגדר מפתח API של Hevy" };

  // Re-read a day of overlap so edits to recent workouts are picked up.
  const since = profile.hevy_last_sync
    ? new Date(new Date(profile.hevy_last_sync).getTime() - 24 * 3600 * 1000)
    : null;

  try {
    const rows = await fetchHevyWorkouts(profile.hevy_api_key, profile.timezone, since);
    if (rows.length) {
      const { error } = await supabase
        .from("workouts")
        .upsert(
          rows.map((r) => ({ ...r, user_id: userId })),
          { onConflict: "user_id,source,external_id" },
        );
      if (error) return { error: error.message };
    }
    await supabase
      .from("profiles")
      .update({ hevy_last_sync: new Date().toISOString() })
      .eq("id", userId);
    invalidate();
    return { message: rows.length ? `סונכרנו ${rows.length} אימונים` : "אין אימונים חדשים" };
  } catch (e) {
    return { error: e instanceof HevyError ? e.message : "הסנכרון עם Hevy נכשל" };
  }
}

export async function regenerateIngestToken(): Promise<void> {
  const userId = await getUserId();
  const supabase = await createClient();
  await supabase
    .from("profiles")
    .update({ ingest_token: crypto.randomUUID() })
    .eq("id", userId);
  invalidate();
}

export async function clearCoach(): Promise<void> {
  const userId = await getUserId();
  const supabase = await createClient();
  await supabase.from("coach_messages").delete().eq("user_id", userId);
  invalidate();
}

/** Reads one coach card; `null` if the message or card doesn't exist (RLS scopes to the user). */
async function getProposal(messageId: string, index: number) {
  if (!z.uuid().safeParse(messageId).success || !Number.isInteger(index) || index < 0) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("coach_messages")
    .select("proposals")
    .eq("id", messageId)
    .eq("role", "assistant")
    .maybeSingle();
  const proposals = (data?.proposals ?? []) as FoodProposal[];
  const proposal = proposals[index];
  return proposal ? { supabase, proposals, proposal } : null;
}

/**
 * Confirms a coach card: saves its items (as edited on the card) to the diary
 * and marks the card as logged.
 */
export async function logCoachProposal(
  messageId: string,
  index: number,
  items: unknown[],
): Promise<ActionResult> {
  const parsed = z.array(ProposalItemSchema).min(1).max(20).safeParse(items);
  if (!parsed.success) return { error: "נתונים לא תקינים" };
  const found = await getProposal(messageId, index);
  if (!found) return { error: "ההצעה לא נמצאה" };
  const { supabase, proposals, proposal } = found;
  if (proposal.status !== "pending") return { error: "ההצעה כבר טופלה" };

  const result = await addEntries(
    proposal.date,
    parsed.data.map((it) => ({
      ...it,
      serving_description: it.serving_description || null,
      meal: proposal.meal,
      source: "manual",
    })),
  );
  if (result?.error) return result;

  proposals[index] = { ...proposal, items: parsed.data, status: "logged" };
  await supabase.from("coach_messages").update({ proposals }).eq("id", messageId);
  return { message: "נשמר" };
}

export async function dismissCoachProposal(messageId: string, index: number): Promise<ActionResult> {
  const found = await getProposal(messageId, index);
  if (!found) return { error: "ההצעה לא נמצאה" };
  const { supabase, proposals, proposal } = found;
  if (proposal.status !== "pending") return;
  proposals[index] = { ...proposal, status: "dismissed" };
  const { error } = await supabase.from("coach_messages").update({ proposals }).eq("id", messageId);
  return error ? { error: error.message } : undefined;
}

/** Sets the number of glasses of water for a day (today or a past day). */
export async function setWater(date: string, glasses: number): Promise<ActionResult> {
  const [userId, profile] = await Promise.all([getUserId(), getProfile()]);
  const count = z.number().int().min(0).max(30).safeParse(glasses);
  if (!count.success) return { error: "מספר כוסות לא תקין" };
  const today = todayIn(profile.timezone);
  const day = isIsoDate(date) && date <= today ? date : today;
  const supabase = await createClient();
  const { error } = await supabase
    .from("daily_water")
    .upsert(
      { user_id: userId, date: day, glasses: count.data, updated_at: new Date().toISOString() },
      { onConflict: "user_id,date" },
    );
  if (error) return { error: "לא הצלחנו לשמור את השתייה. נסו שוב." };
  invalidate();
  return undefined;
}

/**
 * Autosaves the wizard's progress (step + answers so far) so an interrupted
 * onboarding resumes where it stopped. Best effort: the answers also stay in
 * the browser until completion.
 */
export async function saveOnboardingDraft(step: number, draft: unknown): Promise<ActionResult> {
  const s = z.number().int().min(0).max(20).safeParse(step);
  const size = JSON.stringify(draft ?? null).length;
  if (!s.success || size > 20_000) return { error: "לא נשמר" };
  const userId = await getUserId();
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ onboarding_step: s.data, onboarding_draft: draft ?? null })
    .eq("id", userId)
    .eq("onboarding_completed", false); // never touch a completed profile's state
  return error ? { error: "לא הצלחנו לשמור את ההתקדמות" } : undefined;
}

/**
 * Saves the onboarding answers to the profile and marks onboarding complete,
 * in one update. Used for first-time onboarding and for later edits (which
 * keep the profile marked complete). Only reports success once the database
 * confirmed the write.
 */
export async function completeOnboarding(data: unknown): Promise<ActionResult> {
  const parsed = OnboardingSchema.safeParse(data);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "בדקו את הפרטים ונסו שוב" };
  }
  const d = parsed.data;
  const age = ageOn(d.birth_date);
  if (age < 13 || age > 110) return { error: "בדקו את תאריך הלידה" };

  const [userId, profile] = await Promise.all([getUserId(), getProfile()]);
  const supabase = await createClient();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("profiles")
    .update({
      ...d,
      onboarding_completed: true,
      onboarding_completed_at: profile.onboarding_completed_at ?? now,
      profile_setup_version: PROFILE_SETUP_VERSION,
      onboarding_step: 0,
      onboarding_draft: null,
      updated_at: now,
    })
    .eq("id", userId);
  if (error) return { error: "לא הצלחנו לשמור את הפרופיל. הפרטים שמורים כאן, נסו שוב." };

  // Today's weight in the daily log too (weight chart).
  await supabase
    .from("daily_metrics")
    .upsert(
      { user_id: userId, date: todayIn(profile.timezone), weight_kg: d.weight_kg, updated_at: now },
      { onConflict: "user_id,date" },
    );

  // Value = user id, so another account signing in on this device is checked again.
  (await cookies()).set(ONBOARDING_COOKIE, userId, {
    path: "/",
    maxAge: 60 * 60 * 24 * 400,
    sameSite: "lax",
    httpOnly: true,
  });
  invalidate();
  return { message: "נשמר" };
}

import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { addDays, isIsoDate, todayIn } from "./dates";
import type {
  CoachMessage,
  DailyMetrics,
  FoodEntry,
  Profile,
  Workout,
} from "./types";

/** Signed-in user id (from the verified JWT). Redirects to /login otherwise. */
export const getUserId = cache(async (): Promise<string> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) redirect("/login");
  return sub;
});

export const getUserEmail = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return (data?.claims?.email as string | undefined) ?? null;
});

export const getProfile = cache(async (): Promise<Profile> => {
  const supabase = await createClient();
  // RLS only exposes the signed-in user's row, so no id filter (and no extra await) is needed.
  const [, { data, error }] = await Promise.all([
    getUserId(), // redirects to /login when signed out
    supabase.from("profiles").select("*").single(),
  ]);
  if (error || !data) throw new Error(`לא נמצא פרופיל: ${error?.message}`);
  return data as Profile;
});

export const TZ_COOKIE = "tz";
export const DEFAULT_TZ = "Asia/Jerusalem";

function pickDate(d: unknown, today: string) {
  return isIsoDate(d) && d <= today ? d : today;
}

/** The requested `?d=` date if valid, else today in the user's timezone. */
export async function resolveDate(d: string | string[] | undefined) {
  const profile = await getProfile();
  const today = todayIn(profile.timezone);
  return { date: pickDate(d, today), today, profile };
}

/**
 * Like `resolveDate`, but loads the day's data in parallel with the profile.
 * The date is first computed from a timezone cookie (set when the profile is
 * saved); if the profile's timezone turns out to give a different day, the data
 * is loaded again. Saves one database round trip on almost every request.
 */
export async function loadDay<T>(
  d: string | string[] | undefined,
  load: (date: string, today: string) => Promise<T>,
) {
  const guessTz = (await cookies()).get(TZ_COOKIE)?.value ?? DEFAULT_TZ;
  let guessToday: string;
  try {
    guessToday = todayIn(guessTz);
  } catch {
    guessToday = todayIn(DEFAULT_TZ);
  }
  const guessDate = pickDate(d, guessToday);

  const [profile, guessed] = await Promise.all([getProfile(), load(guessDate, guessToday)]);
  const today = todayIn(profile.timezone);
  const date = pickDate(d, today);
  const data = date === guessDate && today === guessToday ? guessed : await load(date, today);
  return { profile, today, date, data };
}

export async function getEntries(date: string): Promise<FoodEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("food_entries")
    .select("*")
    .eq("log_date", date)
    .order("eaten_at");
  if (error) throw error;
  return (data ?? []) as FoodEntry[];
}

export async function getEntry(id: string): Promise<FoodEntry | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("food_entries")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  return data as FoodEntry | null;
}

/** Most recent distinct foods, for quick re-adding. */
export async function getRecentFoods(limit = 30): Promise<FoodEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("food_entries")
    .select("*")
    .order("eaten_at", { ascending: false })
    .limit(300);
  const seen = new Set<string>();
  const result: FoodEntry[] = [];
  for (const e of (data ?? []) as FoodEntry[]) {
    const key = `${e.name}|${e.serving_description ?? ""}|${Math.round(e.calories)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(e);
    if (result.length >= limit) break;
  }
  return result;
}

export async function getMetrics(date: string): Promise<DailyMetrics | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("daily_metrics")
    .select("date, steps, active_energy_kcal, resting_energy_kcal, weight_kg")
    .eq("date", date)
    .maybeSingle();
  return data as DailyMetrics | null;
}

/**
 * Glasses of water logged for `date`. `available: false` when the table isn't
 * there yet (migration 0004 not run), so the UI can say so instead of failing.
 */
export async function getWater(date: string): Promise<{ glasses: number; available: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_water")
    .select("glasses")
    .eq("date", date)
    .maybeSingle();
  if (error) return { glasses: 0, available: false };
  return { glasses: data?.glasses ?? 0, available: true };
}

export async function getWorkouts(from: string, to: string): Promise<Workout[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("workouts")
    .select("*")
    .gte("log_date", from)
    .lte("log_date", to)
    .order("started_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Workout[];
}

export type DaySummary = {
  date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  entries: number;
  steps: number | null;
  active_energy_kcal: number | null;
  weight_kg: number | null;
};

/** Per-day totals for the `days` days ending at `to` (inclusive), oldest first. */
export async function getHistory(to: string, days: number): Promise<DaySummary[]> {
  const from = addDays(to, -(days - 1));
  const supabase = await createClient();
  const [foods, metrics] = await Promise.all([
    supabase
      .from("food_entries")
      .select("log_date, calories, protein_g, carbs_g, fat_g, fiber_g")
      .gte("log_date", from)
      .lte("log_date", to),
    supabase
      .from("daily_metrics")
      .select("date, steps, active_energy_kcal, weight_kg")
      .gte("date", from)
      .lte("date", to),
  ]);
  if (foods.error) throw foods.error;

  const byDate = new Map<string, DaySummary>();
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    byDate.set(date, {
      date,
      calories: 0,
      protein_g: 0,
      carbs_g: 0,
      fat_g: 0,
      fiber_g: 0,
      entries: 0,
      steps: null,
      active_energy_kcal: null,
      weight_kg: null,
    });
  }
  for (const f of foods.data ?? []) {
    const d = byDate.get(f.log_date);
    if (!d) continue;
    d.calories += Number(f.calories);
    d.protein_g += Number(f.protein_g);
    d.carbs_g += Number(f.carbs_g);
    d.fat_g += Number(f.fat_g);
    d.fiber_g += Number(f.fiber_g);
    d.entries++;
  }
  for (const m of metrics.data ?? []) {
    const d = byDate.get(m.date);
    if (!d) continue;
    d.steps = m.steps;
    d.active_energy_kcal = m.active_energy_kcal == null ? null : Number(m.active_energy_kcal);
    d.weight_kg = m.weight_kg == null ? null : Number(m.weight_kg);
  }
  return [...byDate.values()];
}

export async function getCoachMessages(limit = 60): Promise<CoachMessage[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("coach_messages")
    .select("id, role, content, proposals, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  return ((data ?? []) as CoachMessage[]).reverse();
}

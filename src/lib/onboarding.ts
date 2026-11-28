import { z } from "zod";

/**
 * Set once the user's onboarding is confirmed complete in the database. The
 * proxy reads it to skip a DB lookup on every request; the database stays the
 * source of truth (a missing cookie just means "check again").
 */
export const ONBOARDING_COOKIE = "mc_onboarded";

/** Bump when the wizard asks for new essentials (profiles.profile_setup_version). */
export const PROFILE_SETUP_VERSION = 1;

const goals = ["maintain", "lose", "gain", "habits", "track"] as const;
const activities = ["sedentary", "light", "moderate", "active", "very_active"] as const;
const patterns = ["three_meals", "meals_and_snacks", "small_frequent", "flexible"] as const;

/** Everything the wizard collects. Optional fields may be skipped. */
export const OnboardingSchema = z.object({
  display_name: z.string().trim().min(1, "איך לקרוא לך?").max(40),
  birth_date: z.iso.date(),
  sex: z.enum(["male", "female"]).nullable(),
  height_cm: z.number().min(120, "גובה בין 120 ל-230 ס״מ").max(230, "גובה בין 120 ל-230 ס״מ"),
  weight_kg: z.number().min(30, "משקל בין 30 ל-300 ק״ג").max(300, "משקל בין 30 ל-300 ק״ג"),
  goal_type: z.enum(goals),
  activity_level: z.enum(activities),
  diet_preferences: z.array(z.string().max(32)).max(12),
  allergies: z.array(z.string().max(32)).max(16),
  avoided_foods: z.string().trim().max(300).nullable(),
  meals_per_day: z.number().int().min(1).max(8).nullable(),
  meal_pattern: z.enum(patterns).nullable(),
  liked_foods: z.string().trim().max(300).nullable(),
  goal_calories: z.number().int().min(1000).max(6000).nullable(),
  goal_protein_g: z.number().int().min(20).max(400).nullable(),
  goal_carbs_g: z.number().int().min(0).max(800).nullable(),
  goal_fat_g: z.number().int().min(10).max(300).nullable(),
  goal_fiber_g: z.number().int().min(5).max(100).nullable(),
});

export type OnboardingData = z.infer<typeof OnboardingSchema>;

/** Age from an ISO birth date, today in the device's calendar. */
export function ageOn(birthDate: string, today: Date = new Date()) {
  const [y, m, d] = birthDate.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return age;
}

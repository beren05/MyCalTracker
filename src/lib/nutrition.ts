import type {
  ActivityLevel,
  GoalType,
  Meal,
  Nutrients,
  Profile,
} from "./types";

export const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snack"];

export const MEAL_LABELS: Record<Meal, string> = {
  breakfast: "ארוחת בוקר",
  lunch: "ארוחת צהריים",
  dinner: "ארוחת ערב",
  snack: "נשנושים",
};

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: "יושבני (כמעט בלי פעילות)",
  light: "קל (1–3 אימונים בשבוע)",
  moderate: "בינוני (3–5 אימונים בשבוע)",
  active: "פעיל (6–7 אימונים בשבוע)",
  very_active: "פעיל מאוד (עבודה פיזית + אימונים)",
};

export const GOAL_LABELS: Record<GoalType, string> = {
  maintain: "לשמור על המשקל",
  lose: "לרדת במשקל",
  gain: "לעלות במשקל",
  habits: "לשפר הרגלי תזונה",
  track: "לעקוב אחרי התזונה",
};

/** Lifestyle preferences (not medical). Allergies are a separate list. */
export const DIET_OPTIONS = [
  { id: "none", label: "ללא הגבלות מיוחדות" },
  { id: "vegetarian", label: "צמחוני" },
  { id: "vegan", label: "טבעוני" },
  { id: "gluten_free", label: "ללא גלוטן" },
  { id: "kosher", label: "כשר" },
  { id: "low_lactose", label: "דל לקטוז" },
] as const;

export const ALLERGY_OPTIONS = [
  { id: "peanuts", label: "בוטנים" },
  { id: "tree_nuts", label: "אגוזים" },
  { id: "sesame", label: "שומשום" },
  { id: "milk", label: "חלב" },
  { id: "eggs", label: "ביצים" },
  { id: "soy", label: "סויה" },
  { id: "fish", label: "דגים" },
  { id: "shellfish", label: "פירות ים" },
  { id: "wheat", label: "חיטה" },
] as const;

export const MEAL_PATTERN_LABELS = {
  three_meals: "3 ארוחות",
  meals_and_snacks: "ארוחות ונשנושים",
  small_frequent: "הרבה ארוחות קטנות",
  flexible: "גמיש, משתנה מיום ליום",
} as const;

/** Rough daily water guidance: ~33 ml per kg, in 250 ml glasses (6–14). */
export function waterGlasses(weightKg: number | null) {
  if (!weightKg) return 8;
  return Math.min(14, Math.max(6, Math.round((weightKg * 33) / 250)));
}

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

export const ZERO: Nutrients = {
  calories: 0,
  protein_g: 0,
  carbs_g: 0,
  fat_g: 0,
  fiber_g: 0,
};

export function sumNutrients(items: Partial<Nutrients>[]): Nutrients {
  return items.reduce<Nutrients>(
    (acc, i) => ({
      calories: acc.calories + Number(i.calories ?? 0),
      protein_g: acc.protein_g + Number(i.protein_g ?? 0),
      carbs_g: acc.carbs_g + Number(i.carbs_g ?? 0),
      fat_g: acc.fat_g + Number(i.fat_g ?? 0),
      fiber_g: acc.fiber_g + Number(i.fiber_g ?? 0),
    }),
    { ...ZERO },
  );
}

/** Meal implied by the local hour, used as the default when adding food. */
/** Short labels for tight controls (the meal picker). */
export const MEAL_SHORT: Record<Meal, string> = {
  breakfast: "בוקר",
  lunch: "צהריים",
  dinner: "ערב",
  snack: "נשנוש",
};

export function mealForHour(hour: number): Meal {
  if (hour >= 4 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 17 && hour < 23) return "dinner";
  return "snack";
}

export function round(n: number | null | undefined, digits = 0): number {
  const f = 10 ** digits;
  return Math.round(Number(n ?? 0) * f) / f;
}

export type SuggestedGoals = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  tdee: number;
};

/**
 * Estimated daily targets: Mifflin-St Jeor BMR × activity factor, adjusted for
 * the goal. Estimates, not medical advice. Guardrails:
 * - Needs age, height and weight; returns null otherwise (no guessing).
 * - Biological sex is optional: without it the formula's two constants are
 *   averaged (a neutral estimate).
 * - Under 18: never a calorie deficit.
 * - Weight loss: a moderate deficit (15% of TDEE, at most 500 kcal) and never
 *   below the estimated resting energy (BMR).
 * - "habits" / "track": maintenance energy.
 */
export function suggestGoals(input: {
  sex: Profile["sex"];
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal_type: GoalType | null;
}): SuggestedGoals | null {
  const { sex, age, height_cm, weight_kg } = input;
  if (!age || !height_cm || !weight_kg) return null;

  const sexConstant = sex === "male" ? 5 : sex === "female" ? -161 : -78;
  const bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + sexConstant;
  const tdee = bmr * ACTIVITY_FACTOR[input.activity_level ?? "light"];
  let goal = input.goal_type ?? "maintain";
  if (age < 18 && goal === "lose") goal = "maintain";
  const deficit = Math.min(500, tdee * 0.15);
  const calories = Math.round(
    goal === "lose" ? Math.max(bmr, tdee - deficit) : goal === "gain" ? tdee + 300 : tdee,
  );

  const protein_g = Math.round(weight_kg * (goal === "lose" || goal === "gain" ? 2 : 1.6));
  const fat_g = Math.round((calories * 0.27) / 9);
  const carbs_g = Math.max(
    0,
    Math.round((calories - protein_g * 4 - fat_g * 9) / 4),
  );
  const fiber_g = Math.round((calories / 1000) * 14);

  return { calories, protein_g, carbs_g, fat_g, fiber_g, tdee: Math.round(tdee) };
}

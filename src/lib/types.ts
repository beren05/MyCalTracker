export type Meal = "breakfast" | "lunch" | "dinner" | "snack";
export type EntrySource = "photo" | "manual" | "database" | "barcode";
/** habits / track: no calorie change, the goal is awareness and routine. */
export type GoalType = "lose" | "maintain" | "gain" | "habits" | "track";
export type MealPattern = "three_meals" | "meals_and_snacks" | "small_frequent" | "flexible";
export type ActivityLevel =
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";

export type Profile = {
  id: string;
  display_name: string | null;
  sex: "male" | "female" | null;
  birth_date: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity_level: ActivityLevel | null;
  goal_type: GoalType | null;
  goal_calories: number | null;
  goal_protein_g: number | null;
  goal_carbs_g: number | null;
  goal_fat_g: number | null;
  goal_fiber_g: number | null;
  timezone: string;
  hevy_api_key: string | null;
  hevy_last_sync: string | null;
  ingest_token: string;
  // Onboarding (migration 0005; absent until it runs, hence optional).
  onboarding_completed?: boolean;
  onboarding_completed_at?: string | null;
  profile_setup_version?: number;
  onboarding_step?: number;
  onboarding_draft?: unknown;
  diet_preferences?: string[];
  allergies?: string[];
  avoided_foods?: string | null;
  meals_per_day?: number | null;
  meal_pattern?: MealPattern | null;
  liked_foods?: string | null;
};

export type Nutrients = {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
};

export type FoodEntry = Nutrients & {
  id: string;
  log_date: string;
  eaten_at: string;
  meal: Meal | null;
  name: string;
  serving_description: string | null;
  sugar_g: number | null;
  sodium_mg: number | null;
  source: EntrySource;
  photo_path: string | null;
  ai_confidence: number | null;
};

/** Shape used when creating entries from the client. */
export type NewEntry = Nutrients & {
  name: string;
  serving_description?: string | null;
  sugar_g?: number | null;
  sodium_mg?: number | null;
  meal: Meal;
  source: EntrySource;
  photo_path?: string | null;
  ai_confidence?: number | null;
};

export type DailyMetrics = {
  date: string;
  steps: number | null;
  active_energy_kcal: number | null;
  resting_energy_kcal: number | null;
  weight_kg: number | null;
};

export type Workout = {
  id: string;
  source: "hevy" | "health" | "manual";
  title: string;
  started_at: string;
  log_date: string;
  duration_min: number | null;
  calories: number | null;
  volume_kg: number | null;
  details: unknown;
};

/** One food in a coach proposal (values for the whole portion). */
export type ProposalItem = Nutrients & {
  name: string;
  serving_description: string;
};

/** Food entries the coach proposed in chat; saved only when the user confirms. */
export type FoodProposal = {
  date: string;
  meal: Meal;
  items: ProposalItem[];
  status: "pending" | "logged" | "dismissed";
};

export type CoachMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  proposals: FoodProposal[];
  created_at: string;
};

/** A food from an external database, with values per 100 g. */
export type FoodSearchResult = {
  id: string;
  name: string;
  brand: string | null;
  source: "off" | "usda";
  barcode: string | null;
  servingGrams: number | null;
  per100g: Nutrients & { sugar_g: number | null; sodium_mg: number | null };
};

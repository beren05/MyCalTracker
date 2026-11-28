import { Suspense } from "react";
import { getProfile } from "@/lib/data";
import { OnboardingWizard } from "./wizard";

/**
 * Personal onboarding. The proxy sends users here until their profile is set
 * up (profiles.onboarding_completed); `?mode=edit` reopens it from Profile to
 * edit details without resetting completion.
 */
export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pt-[calc(env(safe-area-inset-top)+12px)] pb-[calc(env(safe-area-inset-bottom)+16px)]">
      <Suspense fallback={<div className="skeleton mt-16 h-72 rounded-3xl" aria-hidden />}>
        <Loader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Loader({ searchParams }: Pick<PageProps<"/onboarding">, "searchParams">) {
  const [{ mode }, profile] = await Promise.all([searchParams, getProfile()]);
  const editing = mode === "edit";
  return (
    <OnboardingWizard
      editing={editing}
      profile={{
        display_name: profile.display_name,
        birth_date: profile.birth_date,
        sex: profile.sex,
        height_cm: profile.height_cm != null ? Number(profile.height_cm) : null,
        weight_kg: profile.weight_kg != null ? Number(profile.weight_kg) : null,
        goal_type: profile.goal_type,
        activity_level: profile.activity_level,
        diet_preferences: profile.diet_preferences ?? [],
        allergies: profile.allergies ?? [],
        avoided_foods: profile.avoided_foods ?? null,
        meals_per_day: profile.meals_per_day ?? null,
        meal_pattern: profile.meal_pattern ?? null,
        liked_foods: profile.liked_foods ?? null,
        goal_calories: profile.goal_calories,
        goal_protein_g: profile.goal_protein_g,
        goal_carbs_g: profile.goal_carbs_g,
        goal_fat_g: profile.goal_fat_g,
        goal_fiber_g: profile.goal_fiber_g,
      }}
      resumeStep={editing ? null : (profile.onboarding_step ?? 0)}
      draft={editing ? null : (profile.onboarding_draft ?? null)}
    />
  );
}

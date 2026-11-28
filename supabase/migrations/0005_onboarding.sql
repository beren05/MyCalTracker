-- Personal onboarding wizard (/onboarding). Safe to re-run.
-- Everything lives on the existing profiles row (one per user, RLS: id = auth.uid()).

alter table public.profiles
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists profile_setup_version smallint not null default 0,
  -- Resume support: last step reached and the answers so far (cleared on completion).
  add column if not exists onboarding_step smallint not null default 0,
  add column if not exists onboarding_draft jsonb,
  -- Food preferences (lifestyle) and allergies are kept separate on purpose.
  add column if not exists diet_preferences text[] not null default '{}',
  add column if not exists allergies text[] not null default '{}',
  add column if not exists avoided_foods text,
  add column if not exists meals_per_day smallint check (meals_per_day between 1 and 8),
  add column if not exists meal_pattern text
    check (meal_pattern in ('three_meals', 'meals_and_snacks', 'small_frequent', 'flexible')),
  add column if not exists liked_foods text;

-- New goals that don't change calories: better habits / just tracking.
alter table public.profiles drop constraint if exists profiles_goal_type_check;
alter table public.profiles add constraint profiles_goal_type_check
  check (goal_type in ('lose', 'maintain', 'gain', 'habits', 'track'));

-- Existing users who already set up their profile shouldn't see the wizard.
update public.profiles
set onboarding_completed = true,
    onboarding_completed_at = coalesce(onboarding_completed_at, now()),
    profile_setup_version = greatest(profile_setup_version, 1)
where onboarding_completed = false
  and (
    goal_calories is not null
    or (height_cm is not null and weight_kg is not null and birth_date is not null)
  );

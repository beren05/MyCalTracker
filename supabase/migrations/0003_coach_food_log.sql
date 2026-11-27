-- Coach can propose food diary entries as cards the user confirms in the chat,
-- and the home page shows cached daily AI feedback (daily_insights, below).
-- Each assistant message keeps its cards (FoodProposal[] in src/lib/types.ts):
--   [{ "date": "2026-11-27", "meal": "dinner", "status": "pending" | "logged" | "dismissed",
--      "items": [{ "name", "serving_description", "calories", "protein_g",
--                  "carbs_g", "fat_g", "fiber_g" }] }]
-- Covered by the existing "own coach messages" RLS policy (for all, user_id = auth.uid()).
-- Safe to re-run: every statement checks whether it was already applied.

alter table public.coach_messages
  add column if not exists proposals jsonb not null default '[]'::jsonb;

-- ── Daily AI feedback on the home page ─────────────────────────────────────
-- One row per user per day. `fingerprint` captures what the feedback was based
-- on (entries, totals, goals, part of the day); the app regenerates the
-- feedback only when it changes, so revisiting the home page costs nothing.
create table if not exists public.daily_insights (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  fingerprint text not null,
  insight jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_insights enable row level security;

drop policy if exists "own daily insights" on public.daily_insights;
create policy "own daily insights" on public.daily_insights
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

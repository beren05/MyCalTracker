-- Hydration tracking (home page).
-- Safe to re-run: every statement checks whether it was already applied.

-- ── Water: one row per user per day, counted in glasses (250 ml) ──────────
create table if not exists public.daily_water (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  glasses smallint not null default 0 check (glasses between 0 and 30),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_water enable row level security;

drop policy if exists "own water" on public.daily_water;
create policy "own water" on public.daily_water
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Run in Supabase → SQL Editor, after 0001_init.sql.

-- ── Profile additions ────────────────────────────────────────────────
alter table public.profiles
  add column timezone text not null default 'Asia/Jerusalem',
  add column weight_kg numeric,
  add column activity_level text
    check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  add column hevy_api_key text,
  add column hevy_last_sync timestamptz,
  -- Secret used by the iOS Shortcut that pushes Apple Health data.
  add column ingest_token uuid not null default gen_random_uuid();

create unique index profiles_ingest_token on public.profiles (ingest_token);

-- ── Food log: explicit calendar day (in the user's timezone) ─────────
alter table public.food_entries
  add column log_date date;

update public.food_entries f
set log_date = (f.eaten_at at time zone p.timezone)::date
from public.profiles p
where p.id = f.user_id and f.log_date is null;

alter table public.food_entries
  alter column log_date set not null,
  alter column log_date set default (now() at time zone 'Asia/Jerusalem')::date;

create index food_entries_user_date on public.food_entries (user_id, log_date);

-- ── Daily health metrics (Apple Health via Shortcut, or manual weight) ─
create table public.daily_metrics (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  steps integer,
  active_energy_kcal numeric,
  resting_energy_kcal numeric,
  weight_kg numeric,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.daily_metrics enable row level security;

create policy "own daily metrics" on public.daily_metrics
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Workouts (Hevy sync or Apple Health) ─────────────────────────────
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('hevy', 'health', 'manual')),
  external_id text,
  title text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  log_date date not null,
  duration_min numeric,
  calories numeric,
  volume_kg numeric,
  details jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, source, external_id)
);

create index workouts_user_date on public.workouts (user_id, log_date desc);

alter table public.workouts enable row level security;

create policy "own workouts" on public.workouts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── AI coach conversation ────────────────────────────────────────────
create table public.coach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index coach_messages_user_time on public.coach_messages (user_id, created_at);

alter table public.coach_messages enable row level security;

create policy "own coach messages" on public.coach_messages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Apple Health ingest (called by the API route with the Shortcut token) ─
-- SECURITY DEFINER so the request needs no user session: the secret token
-- identifies the user. Only touches that user's rows.
create function public.ingest_health(p_token uuid, p_payload jsonb)
returns void
language plpgsql
security definer set search_path = ''
as $$
declare
  v_user uuid;
  v_tz text;
  v_date date;
  w jsonb;
begin
  select id, timezone into v_user, v_tz
  from public.profiles where ingest_token = p_token;
  if v_user is null then
    raise exception 'invalid token' using errcode = '28000';
  end if;

  v_date := coalesce((p_payload ->> 'date')::date, (now() at time zone v_tz)::date);

  insert into public.daily_metrics as m
    (user_id, date, steps, active_energy_kcal, resting_energy_kcal, weight_kg, updated_at)
  values (
    v_user, v_date,
    nullif(p_payload ->> 'steps', '')::numeric::integer,
    nullif(p_payload ->> 'active_energy_kcal', '')::numeric,
    nullif(p_payload ->> 'resting_energy_kcal', '')::numeric,
    nullif(p_payload ->> 'weight_kg', '')::numeric,
    now()
  )
  on conflict (user_id, date) do update set
    steps = coalesce(excluded.steps, m.steps),
    active_energy_kcal = coalesce(excluded.active_energy_kcal, m.active_energy_kcal),
    resting_energy_kcal = coalesce(excluded.resting_energy_kcal, m.resting_energy_kcal),
    weight_kg = coalesce(excluded.weight_kg, m.weight_kg),
    updated_at = now();

  if nullif(p_payload ->> 'weight_kg', '') is not null then
    update public.profiles set weight_kg = (p_payload ->> 'weight_kg')::numeric, updated_at = now()
    where id = v_user;
  end if;

  for w in select * from jsonb_array_elements(coalesce(p_payload -> 'workouts', '[]'::jsonb))
  loop
    insert into public.workouts
      (user_id, source, external_id, title, started_at, ended_at, log_date, duration_min, calories)
    values (
      v_user, 'health',
      coalesce(w ->> 'id', w ->> 'start'),
      coalesce(nullif(w ->> 'title', ''), 'אימון'),
      (w ->> 'start')::timestamptz,
      nullif(w ->> 'end', '')::timestamptz,
      ((w ->> 'start')::timestamptz at time zone v_tz)::date,
      nullif(w ->> 'duration_min', '')::numeric,
      nullif(w ->> 'calories', '')::numeric
    )
    on conflict (user_id, source, external_id) do update set
      title = excluded.title,
      ended_at = excluded.ended_at,
      duration_min = excluded.duration_min,
      calories = excluded.calories;
  end loop;
end;
$$;

revoke all on function public.ingest_health(uuid, jsonb) from public;
grant execute on function public.ingest_health(uuid, jsonb) to anon, authenticated;

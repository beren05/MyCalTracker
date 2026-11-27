-- Run in Supabase → SQL Editor.

-- Profile + daily goals (one row per user, created automatically on sign-up)
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  sex text check (sex in ('male', 'female')),
  birth_date date,
  height_cm numeric,
  goal_type text check (goal_type in ('lose', 'maintain', 'gain')),
  goal_calories integer,
  goal_protein_g integer,
  goal_carbs_g integer,
  goal_fat_g integer,
  goal_fiber_g integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Food log
create table public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  eaten_at timestamptz not null default now(),
  meal text check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  name text not null,
  serving_description text,
  calories numeric not null default 0,
  protein_g numeric not null default 0,
  carbs_g numeric not null default 0,
  fat_g numeric not null default 0,
  fiber_g numeric not null default 0,
  sugar_g numeric,
  sodium_mg numeric,
  source text not null check (source in ('photo', 'manual', 'database', 'barcode')),
  photo_path text,           -- path inside the "food-photos" storage bucket
  ai_confidence numeric,     -- 0..1, set when source = 'photo'
  created_at timestamptz not null default now()
);

create index food_entries_user_time on public.food_entries (user_id, eaten_at desc);

alter table public.food_entries enable row level security;

create policy "own food entries" on public.food_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Private bucket for meal photos; files are stored under "<user_id>/..."
insert into storage.buckets (id, name, public) values ('food-photos', 'food-photos', false);

create policy "own food photos" on storage.objects
  for all to authenticated
  using (bucket_id = 'food-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'food-photos' and (storage.foldername(name))[1] = auth.uid()::text);

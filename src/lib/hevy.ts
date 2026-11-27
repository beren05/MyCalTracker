import "server-only";
import { dateIn } from "./dates";

type HevySet = {
  type?: string;
  weight_kg?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  distance_meters?: number | null;
};

type HevyWorkout = {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  exercises?: { title: string; sets?: HevySet[] }[];
};

export type WorkoutRow = {
  source: "hevy";
  external_id: string;
  title: string;
  started_at: string;
  ended_at: string;
  log_date: string;
  duration_min: number;
  volume_kg: number;
  details: { exercises: { title: string; sets: number; best: string }[] };
};

export class HevyError extends Error {}

/**
 * Fetches Hevy workouts newest-first until one starts before `since`
 * (or `maxPages` pages have been read).
 */
export async function fetchHevyWorkouts(
  apiKey: string,
  timeZone: string,
  since: Date | null,
  maxPages = 10,
): Promise<WorkoutRow[]> {
  const rows: WorkoutRow[] = [];

  for (let page = 1; page <= maxPages; page++) {
    const res = await fetch(
      `https://api.hevyapp.com/v1/workouts?page=${page}&pageSize=10`,
      {
        headers: { "api-key": apiKey, accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      },
    );
    if (res.status === 401 || res.status === 403) {
      throw new HevyError("מפתח ה-API של Hevy לא תקין");
    }
    if (res.status === 404) break; // past the last page
    if (!res.ok) throw new HevyError(`Hevy החזיר שגיאה ${res.status}`);

    const json = (await res.json()) as { page_count?: number; workouts?: HevyWorkout[] };
    const workouts = json.workouts ?? [];
    let reachedOld = false;

    for (const w of workouts) {
      const start = new Date(w.start_time);
      if (since && start < since) {
        reachedOld = true;
        break;
      }
      const end = new Date(w.end_time);
      let volume = 0;
      const exercises = (w.exercises ?? []).map((e) => {
        const sets = e.sets ?? [];
        let best: HevySet | null = null;
        for (const s of sets) {
          volume += (s.weight_kg ?? 0) * (s.reps ?? 0);
          if (!best || (s.weight_kg ?? 0) > (best.weight_kg ?? 0)) best = s;
        }
        return {
          title: e.title,
          sets: sets.length,
          best: best?.weight_kg
            ? `${best.weight_kg}kg × ${best.reps ?? 0}`
            : best?.reps
              ? `${best.reps} חזרות`
              : "",
        };
      });

      rows.push({
        source: "hevy",
        external_id: w.id,
        title: w.title,
        started_at: start.toISOString(),
        ended_at: end.toISOString(),
        log_date: dateIn(start, timeZone),
        duration_min: Math.round((end.getTime() - start.getTime()) / 60000),
        volume_kg: Math.round(volume),
        details: { exercises },
      });
    }

    if (reachedOld || workouts.length === 0 || page >= (json.page_count ?? page)) break;
  }

  return rows;
}

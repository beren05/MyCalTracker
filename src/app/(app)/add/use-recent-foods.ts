"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { FoodEntry } from "@/lib/types";

const LIMIT = 30;
const STORAGE_KEY = "mycal.recent-foods.v1";

// Last list fetched this session: reopening the logger shows it at once.
let memory: FoodEntry[] | null = null;

function readStored(): FoodEntry[] | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as FoodEntry[]) : null;
  } catch {
    return null;
  }
}

/** Distinct recent foods (same rule as the server's getRecentFoods). */
function distinct(rows: FoodEntry[]) {
  const seen = new Set<string>();
  const result: FoodEntry[] = [];
  for (const e of rows) {
    const key = `${e.name}|${e.serving_description ?? ""}|${Math.round(e.calories)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(e);
    if (result.length >= LIMIT) break;
  }
  return result;
}

/**
 * Recent foods for the logger, loaded in the browser (RLS limits rows to the
 * signed-in user). Shows the cached list immediately (memory, else the last
 * copy on this device) and refreshes it in the background. `null` = nothing
 * to show yet.
 */
export function useRecentFoods() {
  const [foods, setFoods] = useState<FoodEntry[] | null>(() => memory ?? readStored());

  useEffect(() => {
    let cancelled = false;
    void createClient()
      .from("food_entries")
      .select("*")
      .order("eaten_at", { ascending: false })
      .limit(300)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const list = distinct(data as FoodEntry[]);
        memory = list;
        setFoods(list);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        } catch {}
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return foods;
}

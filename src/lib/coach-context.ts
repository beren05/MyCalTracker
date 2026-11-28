import "server-only";
import { getEntries, getHistory, getWorkouts, loadDay } from "@/lib/data";
import { addDays, ageFrom, formatTime } from "@/lib/dates";
import { ALLERGY_OPTIONS, DIET_OPTIONS, MEAL_LABELS, round, suggestGoals } from "@/lib/nutrition";

/**
 * Everything the coach knows about the user, as Hebrew text for the system
 * prompt: profile, goals, today's log, the last 14 days and workouts.
 * Shared by the coach chat and the home-page feedback card.
 */
export async function buildCoachContext(): Promise<{ context: string; today: string }> {
  const {
    profile,
    today,
    data: [entries, history, workouts],
  } = await loadDay(undefined, (today) =>
    Promise.all([getEntries(today), getHistory(today, 14), getWorkouts(addDays(today, -13), today)]),
  );

  const age = ageFrom(profile.birth_date, today);
  const suggested = suggestGoals({ ...profile, age });
  const lines: string[] = [];

  lines.push(
    `# הקשר (נכון ל-${today}, שעה נוכחית ${formatTime(new Date().toISOString(), profile.timezone)}, אזור זמן ${profile.timezone})`,
  );
  lines.push(
    `## פרופיל\nשם: ${profile.display_name ?? "-"} | מין: ${profile.sex === "male" ? "זכר" : profile.sex === "female" ? "נקבה" : "-"} | גיל: ${age ?? "-"} | גובה: ${profile.height_cm ?? "-"} ס"מ | משקל: ${profile.weight_kg ?? "-"} ק"ג | רמת פעילות: ${profile.activity_level ?? "-"} | מטרה: ${profile.goal_type ?? "-"}` +
      (suggested ? ` | TDEE משוער: ${suggested.tdee}` : ""),
  );
  const diet = [
    profile.diet_preferences?.length ? `סגנון: ${profile.diet_preferences.map((id) => DIET_OPTIONS.find((o) => o.id === id)?.label ?? id).join(", ")}` : null,
    profile.allergies?.length ? `אלרגיות (חובה להימנע): ${profile.allergies.map((id) => ALLERGY_OPTIONS.find((o) => o.id === id)?.label ?? id).join(", ")}` : null,
    profile.avoided_foods ? `לא אוכל/ת: ${profile.avoided_foods}` : null,
    profile.liked_foods ? `אוהב/ת: ${profile.liked_foods}` : null,
    profile.meals_per_day ? `ארוחות ביום: ${profile.meals_per_day}` : null,
  ].filter(Boolean);
  if (diet.length) lines.push(`## העדפות תזונה
${diet.join(" | ")}`);
  lines.push(
    `## יעדים יומיים\nקלוריות ${profile.goal_calories ?? "-"} | חלבון ${profile.goal_protein_g ?? "-"}ג | פחמימות ${profile.goal_carbs_g ?? "-"}ג | שומן ${profile.goal_fat_g ?? "-"}ג | סיבים ${profile.goal_fiber_g ?? "-"}ג`,
  );

  const todayRow = history[history.length - 1];
  lines.push(
    `## היום (${today}) — נאכל עד עכשיו: ${round(todayRow.calories)} קק"ל, חלבון ${round(todayRow.protein_g)}ג, פחמימות ${round(todayRow.carbs_g)}ג, שומן ${round(todayRow.fat_g)}ג, סיבים ${round(todayRow.fiber_g)}ג`,
  );
  if (entries.length) {
    for (const e of entries) {
      lines.push(
        `- [${e.meal ? MEAL_LABELS[e.meal] : "-"}] ${e.name}${e.serving_description ? ` (${e.serving_description})` : ""}: ${round(e.calories)} קק"ל, ח${round(e.protein_g)} פ${round(e.carbs_g)} ש${round(e.fat_g)}`,
      );
    }
  } else {
    lines.push("- עוד לא נרשם אוכל היום");
  }

  lines.push(
    "## 14 הימים האחרונים\nתאריך | קק\"ל | חלבון | פחמ' | שומן | סיבים | פריטים | צעדים | קלוריות פעילות | משקל",
  );
  for (const d of history) {
    lines.push(
      `${d.date} | ${round(d.calories)} | ${round(d.protein_g)} | ${round(d.carbs_g)} | ${round(d.fat_g)} | ${round(d.fiber_g)} | ${d.entries} | ${d.steps ?? "-"} | ${d.active_energy_kcal != null ? round(d.active_energy_kcal) : "-"} | ${d.weight_kg ?? "-"}`,
    );
  }

  lines.push("## אימונים ב-14 הימים האחרונים");
  if (workouts.length) {
    for (const w of workouts) {
      const ex = (w.details as { exercises?: { title: string; sets: number; best: string }[] } | null)
        ?.exercises?.map((e) => `${e.title} ${e.sets}סטים${e.best ? ` (${e.best})` : ""}`)
        .join(", ");
      lines.push(
        `- ${w.log_date} ${w.title} (${w.source})${w.duration_min ? `, ${round(w.duration_min)} דק'` : ""}${w.calories ? `, ${round(w.calories)} קק"ל` : ""}${w.volume_kg ? `, נפח ${w.volume_kg} ק"ג` : ""}${ex ? ` — ${ex}` : ""}`,
      );
    }
  } else {
    lines.push("- אין אימונים רשומים");
  }

  return { context: lines.join("\n"), today };
}

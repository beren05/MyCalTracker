import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { anthropic, COACH_MODEL, FALLBACK_OPTIONS } from "@/lib/ai";
import { buildCoachContext } from "@/lib/coach-context";
import { round, sumNutrients } from "@/lib/nutrition";
import { createClient } from "@/lib/supabase/server";
import type { FoodEntry, Profile } from "@/lib/types";

export const InsightSchema = z.object({
  tone: z
    .enum(["good", "watch", "over"])
    .describe("good = on track, watch = something to adjust, over = clearly past a goal"),
  headline: z.string().describe("One short Hebrew sentence: where the day stands"),
  tips: z
    .array(z.string())
    .describe("1-3 short, concrete Hebrew tips for the rest of the day"),
});

export type Insight = z.infer<typeof InsightSchema>;

const SYSTEM = `אתה המאמן האישי באפליקציית מעקב קלוריות, וכותב משוב קצר שמופיע בכרטיס במסך הבית.

- כתוב בעברית, בגובה העיניים, חם וישיר. בלי מוסר ובלי שיפוטיות.
- headline: משפט אחד קצר על מצב היום עד עכשיו ביחס ליעדים (קלוריות וחלבון קודם כל). השתמש במספרים.
- tips: 1–3 טיפים קצרים ומעשיים להמשך היום, לפי השעה הנוכחית ומה שנשאר מהיעדים. למשל מה לאכול בארוחה הבאה עם כמות. כל טיפ עד משפט אחד.
- אם היום מאוזן, תגיד את זה; לא צריך להמציא בעיה.
- התחשב במגמה של הימים האחרונים ובאימונים רק אם זה רלוונטי להיום.
- בלי עצות רפואיות. אם חסרים יעדים, הטיפ הראשון: להגדיר יעדים בהגדרות.`;

/** Morning / afternoon / evening: advice for "the rest of the day" changes with it. */
function partOfDay(timeZone: string) {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone }).format(new Date()),
  );
  return hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
}

/** What the feedback depends on; a cached insight is reused while this is unchanged. */
function fingerprint(entries: FoodEntry[], profile: Profile) {
  const t = sumNutrients(entries);
  return [
    entries.length,
    round(t.calories),
    round(t.protein_g),
    round(t.carbs_g),
    round(t.fat_g),
    profile.goal_calories,
    profile.goal_protein_g,
    partOfDay(profile.timezone),
  ].join("|");
}

/**
 * Feedback on today's intake. Cached per day in `daily_insights` and only
 * regenerated when the log, the goals or the part of the day changes.
 * Returns null when it can't be produced (e.g. no API key): the card just
 * doesn't show.
 */
export async function getTodayInsight(
  today: string,
  entries: FoodEntry[],
  profile: Profile,
): Promise<Insight | null> {
  const supabase = await createClient();
  const print = fingerprint(entries, profile);

  const { data: cached } = await supabase
    .from("daily_insights")
    .select("fingerprint, insight")
    .eq("date", today)
    .maybeSingle();
  if (cached?.fingerprint === print) {
    const parsed = InsightSchema.safeParse(cached.insight);
    if (parsed.success) return parsed.data;
  }

  try {
    const { context } = await buildCoachContext();
    const response = await anthropic().beta.messages.parse({
      ...FALLBACK_OPTIONS,
      model: COACH_MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: betaZodOutputFormat(InsightSchema) },
      system: SYSTEM,
      messages: [{ role: "user", content: `${context}\n\nכתוב את המשוב על היום.` }],
    });
    if (response.stop_reason !== "end_turn" || !response.parsed_output) return null;
    const insight = response.parsed_output;
    await supabase
      .from("daily_insights")
      .upsert({ date: today, fingerprint: print, insight }, { onConflict: "user_id,date" });
    return insight;
  } catch (e) {
    console.error("daily insight failed", e);
    return null;
  }
}

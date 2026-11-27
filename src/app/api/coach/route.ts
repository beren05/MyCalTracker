import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { anthropic, COACH_MODEL, FALLBACK_OPTIONS } from "@/lib/ai";
import { getCoachMessages, getEntries, getHistory, getWorkouts, loadDay } from "@/lib/data";
import { addDays, ageFrom } from "@/lib/dates";
import { MEAL_LABELS, round, suggestGoals } from "@/lib/nutrition";

export const maxDuration = 120;

const Body = z.object({ message: z.string().trim().min(1).max(4000) });

const INSTRUCTIONS = `אתה מאמן תזונה וכושר אישי בתוך אפליקציית מעקב קלוריות. המשתמש/ת מדבר/ת עברית.

- ענה בעברית, בקצרה ולעניין (בדרך כלל 2–6 משפטים או רשימה קצרה), בטון חם וישיר.
- התבסס על הנתונים האמיתיים שמופיעים בהקשר למטה: יעדים, מה נאכל היום, ממוצעים, משקל, צעדים ואימונים. ציין מספרים כשזה עוזר.
- כשמבקשים רעיון לארוחה, התאם אותו למה שנשאר מהיעדים היומיים (קלוריות וחלבון קודם כל) ותן כמויות והערכת ערכים.
- אל תמציא נתונים שאינם בהקשר; אם חסר מידע (למשל משקל או יעדים), אמור זאת והצע להשלים בהגדרות.
- אתה לא רופא. בשאלות רפואיות, הפרעות אכילה או ירידה חדה מאוד במשקל, הפנה בעדינות לאיש מקצוע.
- אפשר להשתמש ב-Markdown פשוט (הדגשה, רשימות).`;

async function buildContext(): Promise<string> {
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

  lines.push(`# הקשר (נכון ל-${today}, אזור זמן ${profile.timezone})`);
  lines.push(
    `## פרופיל\nשם: ${profile.display_name ?? "-"} | מין: ${profile.sex === "male" ? "זכר" : profile.sex === "female" ? "נקבה" : "-"} | גיל: ${age ?? "-"} | גובה: ${profile.height_cm ?? "-"} ס"מ | משקל: ${profile.weight_kg ?? "-"} ק"ג | רמת פעילות: ${profile.activity_level ?? "-"} | מטרה: ${profile.goal_type ?? "-"}` +
      (suggested ? ` | TDEE משוער: ${suggested.tdee}` : ""),
  );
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

  return lines.join("\n");
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "לא מחובר" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "הודעה ריקה" }, { status: 400 });

  // History is read before the new message is inserted; all three run in parallel.
  const [context, previous, { error: insertError }] = await Promise.all([
    buildContext(),
    getCoachMessages(30),
    supabase
      .from("coach_messages")
      .insert({ user_id: userId, role: "user", content: parsed.data.message }),
  ]);
  if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });

  // The parallel read may already include the message we just inserted.
  const last = previous[previous.length - 1];
  if (last?.role === "user" && last.content === parsed.data.message) previous.pop();
  const firstUser = previous.findIndex((m) => m.role === "user");
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...(firstUser === -1 ? [] : previous.slice(firstUser)).map((m) => ({
      role: m.role,
      content: m.content,
    })),
    { role: "user", content: parsed.data.message },
  ];

  const stream = anthropic().beta.messages.stream({
    ...FALLBACK_OPTIONS,
    model: COACH_MODEL,
    max_tokens: 64000,
    output_config: { effort: "low" },
    system: [
      { type: "text", text: INSTRUCTIONS },
      { type: "text", text: context },
    ],
    messages,
  });

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let text = "";
      try {
        for await (const event of stream) {
          if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            text += event.delta.text;
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          const note = "\n\n(לא אוכל לעזור בזה.)";
          text += note;
          controller.enqueue(encoder.encode(note));
        }
      } catch (e) {
        console.error("coach stream failed", e);
        const note = "\n\n⚠️ אירעה שגיאה בתשובה, נסה/י שוב.";
        text += note;
        controller.enqueue(encoder.encode(note));
      } finally {
        if (text.trim()) {
          await supabase
            .from("coach_messages")
            .insert({ user_id: userId, role: "assistant", content: text });
        }
        controller.close();
      }
    },
    cancel() {
      stream.abort();
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}

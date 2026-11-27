import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { anthropic, COACH_MODEL, FALLBACK_OPTIONS } from "@/lib/ai";
import {
  describeProposals,
  LOG_FOOD_TOOL,
  ProposalInputSchema,
  toProposal,
  type CoachEvent,
} from "@/lib/coach-log";
import { buildCoachContext } from "@/lib/coach-context";
import { getCoachMessages } from "@/lib/data";
import type { FoodProposal } from "@/lib/types";

export const maxDuration = 120;

const Body = z.object({ message: z.string().trim().min(1).max(4000) });

const INSTRUCTIONS = `אתה מאמן תזונה וכושר אישי בתוך אפליקציית מעקב קלוריות. המשתמש/ת מדבר/ת עברית.

- ענה בעברית, בקצרה ולעניין (בדרך כלל 2–6 משפטים או רשימה קצרה), בטון חם וישיר.
- התבסס על הנתונים האמיתיים שמופיעים בהקשר למטה: יעדים, מה נאכל היום, ממוצעים, משקל, צעדים ואימונים. ציין מספרים כשזה עוזר.
- כשמבקשים רעיון לארוחה, התאם אותו למה שנשאר מהיעדים היומיים (קלוריות וחלבון קודם כל) ותן כמויות והערכת ערכים.
- אל תמציא נתונים שאינם בהקשר; אם חסר מידע (למשל משקל או יעדים), אמור זאת והצע להשלים בהגדרות.
- אתה לא רופא. בשאלות רפואיות, הפרעות אכילה או ירידה חדה מאוד במשקל, הפנה בעדינות לאיש מקצוע.
- אפשר להשתמש ב-Markdown פשוט (הדגשה, רשימות).

## רישום אוכל ביומן
- כשהמשתמש/ת מספר/ת מה אכל/ה או מבקש/ת לרשום אוכל, קרא/י לכלי propose_food_log (קריאה אחת לכל ארוחה), עם הערכה לכל פריט בנפרד לפי המנה שנאכלה.
- הכלי מציג כרטיס לאישור; שום דבר לא נשמר עד שהמשתמש/ת לוחץ/ת "הוספה ליומן". לכן אל תכתוב/י שהאוכל כבר נרשם. אחרי הקריאה מספיק משפט קצר אחד, או כלום.
- אם הכמות לא ברורה, הערך/י כמות סבירה וכתוב/י את ההנחה ב-serving_description, במקום לשאול.
- הארוחה: מה שנאמר, ואם לא נאמר, לפי השעה הנוכחית שבהקשר. התאריך: היום, אלא אם נאמר אחרת ("אתמול").
- הצעות קודמות מופיעות בשיחה בסוגריים מרובעים עם הסטטוס שלהן.`;

/** Model calls per reply: a tool round trip, plus room for one retry on a bad tool input. */
const MAX_TURNS = 4;

const TOOL_SHOWN =
  "הכרטיס הוצג למשתמש/ת. עוד לא נשמר כלום: הרישום קורה רק כשהמשתמש/ת מאשר/ת בכרטיס.";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "לא מחובר" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "הודעה ריקה" }, { status: 400 });

  // History is read before the new message is inserted; all three run in parallel.
  const [{ context, today }, previous, { error: insertError }] = await Promise.all([
    buildCoachContext(),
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
    ...(firstUser === -1 ? [] : previous.slice(firstUser))
      .map((m) => ({
        role: m.role,
        // Cards are replayed as one line each, with whether they were logged.
        content: [m.content, describeProposals(m.proposals ?? [])].filter(Boolean).join("\n\n"),
      }))
      .filter((m) => m.content.trim()),
    { role: "user", content: parsed.data.message },
  ];

  const encoder = new TextEncoder();
  let current: { abort(): void } | null = null;

  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: CoachEvent) => {
        if (!closed) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      let text = "";
      const say = (chunk: string) => {
        text += chunk;
        send({ type: "text", text: chunk });
      };
      const proposals: FoodProposal[] = [];

      try {
        for (let turn = 0; turn < MAX_TURNS; turn++) {
          const stream = anthropic().beta.messages.stream({
            ...FALLBACK_OPTIONS,
            model: COACH_MODEL,
            max_tokens: 64000,
            output_config: { effort: "low" },
            system: [
              { type: "text", text: INSTRUCTIONS },
              { type: "text", text: context },
            ],
            tools: [LOG_FOOD_TOOL],
            messages,
          });
          current = stream;

          let final: Anthropic.Beta.BetaMessage;
          try {
            for await (const event of stream) {
              if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
                say(event.delta.text);
              }
            }
            final = await stream.finalMessage();
          } catch (e) {
            // Rate limits, auth, aborts: not ours to retry here.
            if (e instanceof Anthropic.APIError) throw e;
            // Eager input streaming: tool JSON the SDK couldn't parse at all. Re-ask.
            console.error("coach tool input unparseable", e);
            continue;
          }

          if (final.stop_reason === "refusal") {
            say("\n\n(לא אוכל לעזור בזה.)");
            break;
          }
          // max_tokens can cut a tool input short: never act on that turn's tools.
          if (final.stop_reason !== "tool_use") break;

          // Pass the turn back unchanged (thinking blocks included) with the results.
          messages.push({ role: "assistant", content: final.content });
          const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
          for (const block of final.content) {
            if (block.type !== "tool_use") continue;
            const input =
              block.name === LOG_FOOD_TOOL.name ? ProposalInputSchema.safeParse(block.input) : null;
            if (!input?.success) {
              results.push({
                type: "tool_result",
                tool_use_id: block.id,
                is_error: true,
                content: JSON.stringify({ INVALID_JSON: JSON.stringify(block.input) }),
              });
              continue;
            }
            const proposal = toProposal(input.data, today);
            proposals.push(proposal);
            send({ type: "proposal", proposal });
            results.push({ type: "tool_result", tool_use_id: block.id, content: TOOL_SHOWN });
          }
          messages.push({ role: "user", content: results });
        }
      } catch (e) {
        if (!(e instanceof Anthropic.APIUserAbortError)) {
          console.error("coach stream failed", e);
          say("\n\n⚠️ אירעה שגיאה בתשובה, נסה/י שוב.");
        }
      } finally {
        let id: string | null = null;
        if (text.trim() || proposals.length) {
          const { data } = await supabase
            .from("coach_messages")
            .insert({ user_id: userId, role: "assistant", content: text, proposals })
            .select("id")
            .single();
          id = data?.id ?? null;
        }
        // The client needs the id to confirm a card.
        send({ type: "done", id });
        closed = true;
        controller.close();
      }
    },
    cancel() {
      current?.abort();
    },
  });

  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}

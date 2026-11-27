import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { addDays, isIsoDate } from "@/lib/dates";
import { MEAL_LABELS, MEALS, round } from "@/lib/nutrition";
import type { FoodProposal, Meal } from "@/lib/types";

/** How far back the coach may log (e.g. "yesterday I had…"). */
const MAX_DAYS_BACK = 30;

export const ProposalItemSchema = z.object({
  name: z.string().trim().min(1).max(120),
  serving_description: z.string().trim().max(120),
  calories: z.number().min(0).max(5000),
  protein_g: z.number().min(0).max(500),
  carbs_g: z.number().min(0).max(1000),
  fat_g: z.number().min(0).max(500),
  fiber_g: z.number().min(0).max(200),
});

/** Validates the tool input: with eager input streaming the API no longer does. */
export const ProposalInputSchema = z.object({
  date: z.string(),
  meal: z.enum(MEALS as [Meal, ...Meal[]]),
  items: z.array(ProposalItemSchema).min(1).max(20),
});

const number = (description: string) => ({ type: "number" as const, description });

export const LOG_FOOD_TOOL: Anthropic.Beta.BetaTool = {
  name: "propose_food_log",
  description:
    "Shows the user a card proposing food diary entries, with a button to confirm. Nothing is saved " +
    "until the user taps confirm on the card. Use it when the user says what they ate or asks to log " +
    "food. One call per meal; list each food as its own item with values for the whole portion eaten.",
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: "object",
    additionalProperties: false,
    required: ["date", "meal", "items"],
    properties: {
      date: {
        type: "string",
        description: "Day the food was eaten, YYYY-MM-DD. Usually today's date from the context.",
      },
      meal: {
        type: "string",
        enum: MEALS,
        description: "breakfast, lunch, dinner or snack. If not stated, infer from the current time.",
      },
      items: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["name", "serving_description", "calories", "protein_g", "carbs_g", "fat_g", "fiber_g"],
          properties: {
            name: { type: "string", description: "Short Hebrew name of the food." },
            serving_description: {
              type: "string",
              description: 'Hebrew portion, e.g. "150 גרם" or "2 פרוסות"; state assumptions here.',
            },
            calories: number("kcal for the whole portion"),
            protein_g: number("grams"),
            carbs_g: number("grams"),
            fat_g: number("grams"),
            fiber_g: number("grams"),
          },
        },
      },
    },
  },
};

/** Clamp the model's date to a sane range and round the values for display. */
export function toProposal(input: z.infer<typeof ProposalInputSchema>, today: string): FoodProposal {
  const date =
    isIsoDate(input.date) && input.date <= today && input.date >= addDays(today, -MAX_DAYS_BACK)
      ? input.date
      : today;
  return {
    date,
    meal: input.meal,
    status: "pending",
    items: input.items.map((it) => ({
      ...it,
      calories: Math.round(it.calories),
      protein_g: round(it.protein_g, 1),
      carbs_g: round(it.carbs_g, 1),
      fat_g: round(it.fat_g, 1),
      fiber_g: round(it.fiber_g, 1),
    })),
  };
}

const STATUS_LABEL: Record<FoodProposal["status"], string> = {
  pending: "ממתין לאישור המשתמש/ת",
  logged: "נרשם ביומן",
  dismissed: "המשתמש/ת דחה/תה",
};

/**
 * One line per card, appended to the assistant's text when the conversation is
 * replayed, so the coach knows what it proposed and whether it was logged.
 */
export function describeProposals(proposals: FoodProposal[]): string {
  return proposals
    .map(
      (p) =>
        `[הצעת רישום ל${MEAL_LABELS[p.meal]} ${p.date}: ${p.items
          .map((i) => `${i.name} (${i.calories} קק"ל)`)
          .join(", ")} — ${STATUS_LABEL[p.status]}]`,
    )
    .join("\n");
}

/** Streamed from /api/coach as newline-delimited JSON. */
export type CoachEvent =
  | { type: "text"; text: string }
  | { type: "proposal"; proposal: FoodProposal }
  | { type: "done"; id: string | null };

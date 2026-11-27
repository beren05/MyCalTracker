import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

/** Photo/text → nutrition: portion estimates benefit from the most capable model. */
export const MODEL = "claude-opus-5-5";

/** Coach chat: Sonnet costs half as much per token and is plenty for conversation. */
export const COACH_MODEL = "claude-sonnet-5-5";

/**
 * On a safety-classifier refusal, the API re-runs the request on a fallback
 * model inside the same call.
 */
export const FALLBACK_OPTIONS: {
  betas: Anthropic.Beta.AnthropicBeta[];
  fallbacks: "default";
} = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
};

let client: Anthropic | null = null;
export function anthropic() {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export const FoodAnalysisSchema = z.object({
  items: z.array(
    z.object({
      name: z.string().describe("Short Hebrew name of the food"),
      serving_description: z
        .string()
        .describe("Hebrew portion description, e.g. '2 פרוסות (60 גרם)'"),
      grams: z.number().nullable(),
      calories: z.number(),
      protein_g: z.number(),
      carbs_g: z.number(),
      fat_g: z.number(),
      fiber_g: z.number(),
      sugar_g: z.number().nullable(),
      sodium_mg: z.number().nullable(),
    }),
  ),
  confidence: z.number().describe("0..1 overall confidence in the estimate"),
  notes: z
    .string()
    .describe("One or two short Hebrew sentences on assumptions; empty if none"),
});

export type FoodAnalysis = z.infer<typeof FoodAnalysisSchema>;

const ANALYZE_SYSTEM = `You are a precise nutrition estimator for a personal calorie-tracking app used in Israel.
Given a meal photo and/or a text description, identify each distinct food item and estimate its portion and nutrition.

Guidelines:
- Split the meal into separate items (e.g. bread, hummus, salad) so the user can edit each one.
- Estimate portion sizes from visual cues (plate size ~26cm, utensils, hands, packaging). If the user states quantities, trust them.
- Account for hidden calories typical of the dish: cooking oil, tahini, dressings, butter, sugar in drinks.
- Use standard nutrition values (USDA / Israeli food composition tables). Values are for the whole estimated portion, not per 100g.
- Calories should roughly equal 4×protein + 4×carbs + 9×fat (+2×fiber).
- Write names, portion descriptions and notes in Hebrew.
- If the image contains no food, return an empty items list and explain in notes.`;

export async function analyzeFood(input: {
  image?: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" };
  description?: string;
}): Promise<FoodAnalysis> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (input.image) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: input.image.mediaType,
        data: input.image.data,
      },
    });
  }
  content.push({
    type: "text",
    text: input.description?.trim()
      ? `User's description: ${input.description.trim()}`
      : "Estimate the nutrition of the food in this photo.",
  });

  const response = await anthropic().beta.messages.parse({
    ...FALLBACK_OPTIONS,
    model: MODEL,
    max_tokens: 16000,
    output_config: {
      effort: "medium",
      format: betaZodOutputFormat(FoodAnalysisSchema),
    },
    system: ANALYZE_SYSTEM,
    messages: [{ role: "user", content }],
  });

  if (response.stop_reason === "refusal") {
    throw new Error("הבקשה נדחתה על ידי המודל");
  }
  if (!response.parsed_output) {
    throw new Error("לא הצלחנו לפענח את התשובה");
  }
  return response.parsed_output;
}

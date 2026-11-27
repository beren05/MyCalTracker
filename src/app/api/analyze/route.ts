import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@/lib/supabase/server";
import { analyzeFood } from "@/lib/ai";

export const maxDuration = 60;

const Body = z.object({
  photoPath: z.string().max(300).nullish(),
  description: z.string().max(2000).nullish(),
});

const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** Photo and/or text → itemized nutrition estimate (not saved). */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "לא מחובר" }, { status: 401 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (!parsed.data.photoPath && !parsed.data.description?.trim())) {
    return NextResponse.json({ error: "צריך תמונה או תיאור" }, { status: 400 });
  }
  const { photoPath, description } = parsed.data;

  let image: Parameters<typeof analyzeFood>[0]["image"];
  if (photoPath) {
    if (!photoPath.startsWith(`${userId}/`)) {
      return NextResponse.json({ error: "נתיב לא תקין" }, { status: 403 });
    }
    const { data: blob, error } = await supabase.storage
      .from("food-photos")
      .download(photoPath);
    if (error || !blob) {
      return NextResponse.json({ error: "התמונה לא נמצאה" }, { status: 404 });
    }
    const mediaType = MEDIA_TYPES.find((t) => t === blob.type) ?? "image/jpeg";
    image = {
      data: Buffer.from(await blob.arrayBuffer()).toString("base64"),
      mediaType,
    };
  }

  try {
    const analysis = await analyzeFood({ image, description: description ?? undefined });
    return NextResponse.json(analysis);
  } catch (e) {
    console.error("analyze failed", e);
    const message =
      e instanceof Anthropic.RateLimitError
        ? "יותר מדי בקשות, נסה/י שוב בעוד רגע"
        : e instanceof Anthropic.AuthenticationError
          ? "מפתח ה-API של Claude חסר או לא תקין"
          : e instanceof Anthropic.APIError
            ? `שגיאת AI (${e.status})`
            : e instanceof Error
              ? e.message
              : "הניתוח נכשל";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

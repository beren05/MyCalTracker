import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

/**
 * Apple Health ingest for the iOS Shortcut.
 * POST with header `Authorization: Bearer <ingest token>` and JSON body:
 * { date?, steps?, active_energy_kcal?, resting_energy_kcal?, workouts?: [{ id?, title, start, end?, duration_min?, calories? }] }
 *
 * Weight is entered in the app only: a `weight_kg` sent by the Shortcut is
 * accepted but ignored, so an older Health weigh-in never overwrites it.
 */
const num = z.union([z.number(), z.string(), z.null()]).optional();
const Payload = z.object({
  date: z.iso.date().optional(),
  steps: num,
  active_energy_kcal: num,
  resting_energy_kcal: num,
  weight_kg: num,
  workouts: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().optional(),
        start: z.string(),
        end: z.string().optional(),
        duration_min: num,
        calories: num,
      }),
    )
    .optional(),
});

/** Shortcuts sends numbers as strings like "1,234.5" or "8 432". */
function clean(v: unknown) {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : null;
}

export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) {
    return NextResponse.json({ error: "missing or malformed token" }, { status: 401 });
  }

  const parsed = Payload.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid payload", issues: parsed.error.issues }, { status: 400 });
  }
  const p = parsed.data;
  const payload = {
    date: p.date,
    steps: clean(p.steps),
    active_energy_kcal: clean(p.active_energy_kcal),
    resting_energy_kcal: clean(p.resting_energy_kcal),
    weight_kg: null, // weight comes from the app only (see above)
    workouts: (p.workouts ?? []).map((w) => ({
      ...w,
      duration_min: clean(w.duration_min),
      calories: clean(w.calories),
    })),
  };

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false } },
  );
  const { error } = await supabase.rpc("ingest_health", {
    p_token: token,
    p_payload: payload,
  });
  if (error) {
    const unauthorized = error.code === "28000";
    return NextResponse.json(
      { error: unauthorized ? "invalid token" : error.message },
      { status: unauthorized ? 401 : 500 },
    );
  }
  return NextResponse.json({ ok: true });
}

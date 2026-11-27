import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { searchFoods } from "@/lib/food-search";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return NextResponse.json({ error: "לא מחובר" }, { status: 401 });

  const q = request.nextUrl.searchParams.get("q")?.slice(0, 100) ?? "";
  try {
    return NextResponse.json({ results: await searchFoods(q) });
  } catch {
    return NextResponse.json({ results: [], error: "החיפוש נכשל" });
  }
}

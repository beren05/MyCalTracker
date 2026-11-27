import "server-only";
import type { FoodSearchResult } from "./types";

const USER_AGENT = "MyCalTracker/1.0 (personal nutrition tracker)";
const TIMEOUT_MS = 8000;

type OffProduct = {
  code?: string;
  product_name?: string;
  product_name_he?: string;
  brands?: string | string[];
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
};

function num(v: unknown): number | null {
  const n = typeof v === "string" ? parseFloat(v) : (v as number);
  return Number.isFinite(n) ? n : null;
}

function firstBrand(brands: OffProduct["brands"]): string | null {
  const first = Array.isArray(brands) ? brands[0] : brands?.split(",")[0];
  return first?.replace(/^[a-z]{2}:/, "").trim() || null;
}

function fromOff(p: OffProduct): FoodSearchResult | null {
  const n = p.nutriments ?? {};
  const kcal =
    num(n["energy-kcal_100g"]) ??
    (num(n["energy_100g"]) != null ? num(n["energy_100g"])! / 4.184 : null);
  const name = p.product_name_he || p.product_name;
  if (!name || kcal == null) return null;
  const sodium = num(n["sodium_100g"]);
  return {
    id: `off:${p.code}`,
    name,
    brand: firstBrand(p.brands),
    source: "off",
    barcode: p.code ?? null,
    servingGrams: num(p.serving_quantity),
    per100g: {
      calories: kcal,
      protein_g: num(n["proteins_100g"]) ?? 0,
      carbs_g: num(n["carbohydrates_100g"]) ?? 0,
      fat_g: num(n["fat_100g"]) ?? 0,
      fiber_g: num(n["fiber_100g"]) ?? 0,
      sugar_g: num(n["sugars_100g"]),
      sodium_mg: sodium == null ? null : sodium * 1000,
    },
  };
}

const OFF_FIELDS =
  "code,product_name,product_name_he,brands,serving_quantity,nutriments";

export async function lookupBarcode(code: string): Promise<FoodSearchResult | null> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${OFF_FIELDS}`,
    { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { status?: number; product?: OffProduct };
  if (json.status !== 1 || !json.product) return null;
  return fromOff({ ...json.product, code });
}

async function searchOff(q: string): Promise<FoodSearchResult[]> {
  // Open Food Facts "search-a-licious" API (the legacy cgi search is unreliable).
  const url = new URL("https://search.openfoodfacts.org/search");
  url.search = new URLSearchParams({
    q,
    page_size: "20",
    fields: OFF_FIELDS,
  }).toString();
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) return [];
  const json = (await res.json()) as { hits?: OffProduct[] };
  return (json.hits ?? []).map(fromOff).filter((x) => x !== null);
}

type UsdaFood = {
  fdcId: number;
  description: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: { nutrientId: number; value?: number }[];
};

// USDA FoodData Central nutrient ids
const USDA = { kcal: 1008, protein: 1003, fat: 1004, carbs: 1005, fiber: 1079, sugar: 2000, sodium: 1093 };

async function searchUsda(q: string): Promise<FoodSearchResult[]> {
  const key = process.env.USDA_API_KEY || "DEMO_KEY";
  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.search = new URLSearchParams({
    api_key: key,
    query: q,
    pageSize: "15",
    dataType: "Foundation,SR Legacy,Branded",
  }).toString();
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) return [];
  const json = (await res.json()) as { foods?: UsdaFood[] };
  return (json.foods ?? []).flatMap((f) => {
    const get = (id: number) =>
      f.foodNutrients?.find((n) => n.nutrientId === id)?.value ?? null;
    const kcal = get(USDA.kcal);
    if (kcal == null) return [];
    return [
      {
        id: `usda:${f.fdcId}`,
        name: f.description,
        brand: f.brandName || f.brandOwner || null,
        source: "usda" as const,
        barcode: null,
        servingGrams:
          f.servingSize && f.servingSizeUnit?.toLowerCase() === "g"
            ? f.servingSize
            : null,
        per100g: {
          calories: kcal,
          protein_g: get(USDA.protein) ?? 0,
          carbs_g: get(USDA.carbs) ?? 0,
          fat_g: get(USDA.fat) ?? 0,
          fiber_g: get(USDA.fiber) ?? 0,
          sugar_g: get(USDA.sugar),
          sodium_mg: get(USDA.sodium),
        },
      },
    ];
  });
}

/** Searches Open Food Facts (incl. Hebrew/Israeli products) and, for Latin queries, USDA. */
export async function searchFoods(q: string): Promise<FoodSearchResult[]> {
  const query = q.trim();
  if (!query) return [];

  if (/^\d{8,14}$/.test(query)) {
    const product = await lookupBarcode(query).catch(() => null);
    return product ? [product] : [];
  }

  const hasLatin = /[a-z]/i.test(query);
  const [off, usda] = await Promise.allSettled([
    searchOff(query),
    hasLatin ? searchUsda(query) : Promise.resolve([]),
  ]);
  return [
    ...(usda.status === "fulfilled" ? usda.value : []),
    ...(off.status === "fulfilled" ? off.value : []),
  ];
}

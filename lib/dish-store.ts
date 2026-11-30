import type { Dish, SemiFinishedProduct } from "@/lib/dish-types";
import { ensureDishSchema, getSql } from "@/lib/db";

type DishRow = {
  id: string;
  name: string;
  category: string;
  ingredients: Dish["ingredients"];
  previous_ingredients: string | null;
  semi_finished: SemiFinishedProduct[] | null;
  instructions: Dish["instructions"];
  minutes: string;
  servings: string | null;
  base_servings: number | null;
  notes: string;
};

function toDish(row: DishRow): Dish {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    ingredients: row.ingredients,
    previousIngredients: row.previous_ingredients ?? undefined,
    semiFinished: Array.isArray(row.semi_finished) ? row.semi_finished : [],
    instructions: row.instructions,
    minutes: row.minutes ?? "",
    servings: row.servings ?? undefined,
    baseServings: row.base_servings ?? undefined,
    notes: row.notes ?? "",
  };
}

export async function listDishes(): Promise<Dish[]> {
  await ensureDishSchema();
  const sql = getSql();
  const rows = await sql`
    SELECT
      id,
      name,
      category,
      ingredients,
      previous_ingredients,
      semi_finished,
      instructions,
      minutes,
      servings,
      base_servings,
      notes
    FROM dishes
    ORDER BY created_at DESC
  ` as DishRow[];
  return rows.map(toDish);
}

export type DishPageQuery = {
  page?: number;
  pageSize?: number;
  query?: string;
  category?: string;
};

export type DishPage = {
  dishes: Dish[];
  total: number;
  page: number;
  pageSize: number;
};

export async function listDishesPage({
  page = 1,
  pageSize = 10,
  query = "",
  category = "",
}: DishPageQuery = {}): Promise<DishPage> {
  await ensureDishSchema();
  const sql = getSql();
  const safePageSize = Math.min(50, Math.max(1, Math.trunc(pageSize) || 10));
  const safePage = Math.max(1, Math.trunc(page) || 1);
  const offset = (safePage - 1) * safePageSize;
  const nameQuery = query.trim();
  const categoryFilter = category.trim();
  const namePattern = nameQuery ? `%${nameQuery}%` : null;

  let total = 0;
  let rows: DishRow[] = [];

  if (namePattern && categoryFilter) {
    const countRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM dishes
      WHERE category = ${categoryFilter}
        AND name ILIKE ${namePattern}
    ` as { count: number }[];
    total = countRows[0]?.count ?? 0;
    rows = await sql`
      SELECT
        id, name, category, ingredients, previous_ingredients, semi_finished,
        instructions, minutes, servings, base_servings, notes
      FROM dishes
      WHERE category = ${categoryFilter}
        AND name ILIKE ${namePattern}
      ORDER BY created_at DESC
      LIMIT ${safePageSize}
      OFFSET ${offset}
    ` as DishRow[];
  } else if (namePattern) {
    const countRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM dishes
      WHERE name ILIKE ${namePattern}
    ` as { count: number }[];
    total = countRows[0]?.count ?? 0;
    rows = await sql`
      SELECT
        id, name, category, ingredients, previous_ingredients, semi_finished,
        instructions, minutes, servings, base_servings, notes
      FROM dishes
      WHERE name ILIKE ${namePattern}
      ORDER BY created_at DESC
      LIMIT ${safePageSize}
      OFFSET ${offset}
    ` as DishRow[];
  } else if (categoryFilter) {
    const countRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM dishes
      WHERE category = ${categoryFilter}
    ` as { count: number }[];
    total = countRows[0]?.count ?? 0;
    rows = await sql`
      SELECT
        id, name, category, ingredients, previous_ingredients, semi_finished,
        instructions, minutes, servings, base_servings, notes
      FROM dishes
      WHERE category = ${categoryFilter}
      ORDER BY created_at DESC
      LIMIT ${safePageSize}
      OFFSET ${offset}
    ` as DishRow[];
  } else {
    const countRows = await sql`
      SELECT COUNT(*)::int AS count
      FROM dishes
    ` as { count: number }[];
    total = countRows[0]?.count ?? 0;
    rows = await sql`
      SELECT
        id, name, category, ingredients, previous_ingredients, semi_finished,
        instructions, minutes, servings, base_servings, notes
      FROM dishes
      ORDER BY created_at DESC
      LIMIT ${safePageSize}
      OFFSET ${offset}
    ` as DishRow[];
  }

  return {
    dishes: rows.map(toDish),
    total,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function upsertDish(dish: Dish): Promise<Dish> {
  await ensureDishSchema();
  const sql = getSql();
  const semiFinished = Array.isArray(dish.semiFinished) ? dish.semiFinished : [];
  const rows = await sql`
    INSERT INTO dishes (
      id,
      name,
      category,
      ingredients,
      previous_ingredients,
      semi_finished,
      instructions,
      minutes,
      servings,
      base_servings,
      notes,
      updated_at
    ) VALUES (
      ${dish.id},
      ${dish.name},
      ${dish.category},
      ${JSON.stringify(dish.ingredients)}::jsonb,
      ${dish.previousIngredients ?? null},
      ${JSON.stringify(semiFinished)}::jsonb,
      ${JSON.stringify(dish.instructions)}::jsonb,
      ${dish.minutes ?? ""},
      ${dish.servings ?? null},
      ${dish.baseServings ?? null},
      ${dish.notes ?? ""},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      category = EXCLUDED.category,
      ingredients = EXCLUDED.ingredients,
      previous_ingredients = EXCLUDED.previous_ingredients,
      semi_finished = EXCLUDED.semi_finished,
      instructions = EXCLUDED.instructions,
      minutes = EXCLUDED.minutes,
      servings = EXCLUDED.servings,
      base_servings = EXCLUDED.base_servings,
      notes = EXCLUDED.notes,
      updated_at = NOW()
    RETURNING
      id,
      name,
      category,
      ingredients,
      previous_ingredients,
      semi_finished,
      instructions,
      minutes,
      servings,
      base_servings,
      notes
  ` as DishRow[];

  return toDish(rows[0]);
}

export async function deleteDishesByIds(ids: string[]): Promise<number> {
  if (!ids.length) return 0;
  await ensureDishSchema();
  const sql = getSql();
  const rows = await sql`
    DELETE FROM dishes
    WHERE id = ANY(${ids})
    RETURNING id
  ` as { id: string }[];
  return rows.length;
}

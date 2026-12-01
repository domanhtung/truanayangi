import type { Dish, SemiFinishedProduct } from "@/lib/dish-types";
import { ensureDishSchema, getSql } from "@/lib/db";

type DishRow = {
  id: string;
  name: string;
  category: string;
  dish_type: string | null;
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
    dishType: row.dish_type ?? "",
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
      dish_type,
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
  dishType?: string;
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
  dishType = "",
}: DishPageQuery = {}): Promise<DishPage> {
  await ensureDishSchema();
  const sql = getSql();
  const safePageSize = Math.min(50, Math.max(1, Math.trunc(pageSize) || 10));
  const safePage = Math.max(1, Math.trunc(page) || 1);
  const offset = (safePage - 1) * safePageSize;
  const nameQuery = query.trim();
  const categoryFilter = category.trim();
  const dishTypeFilter = dishType.trim();
  const namePattern = nameQuery ? `%${nameQuery}%` : "";

  const countRows = await sql`
    SELECT COUNT(*)::int AS count
    FROM dishes
    WHERE (${categoryFilter} = '' OR category = ${categoryFilter})
      AND (${dishTypeFilter} = '' OR dish_type = ${dishTypeFilter})
      AND (${namePattern} = '' OR name ILIKE ${namePattern})
  ` as { count: number }[];

  const rows = await sql`
    SELECT
      id,
      name,
      category,
      dish_type,
      ingredients,
      previous_ingredients,
      semi_finished,
      instructions,
      minutes,
      servings,
      base_servings,
      notes
    FROM dishes
    WHERE (${categoryFilter} = '' OR category = ${categoryFilter})
      AND (${dishTypeFilter} = '' OR dish_type = ${dishTypeFilter})
      AND (${namePattern} = '' OR name ILIKE ${namePattern})
    ORDER BY created_at DESC
    LIMIT ${safePageSize}
    OFFSET ${offset}
  ` as DishRow[];

  return {
    dishes: rows.map(toDish),
    total: countRows[0]?.count ?? 0,
    page: safePage,
    pageSize: safePageSize,
  };
}

export async function upsertDish(dish: Dish): Promise<Dish> {
  await ensureDishSchema();
  const sql = getSql();
  const semiFinished = Array.isArray(dish.semiFinished) ? dish.semiFinished : [];
  const dishType = dish.dishType?.trim() ?? "";
  const rows = await sql`
    INSERT INTO dishes (
      id,
      name,
      category,
      dish_type,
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
      ${dishType},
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
      dish_type = EXCLUDED.dish_type,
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
      dish_type,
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

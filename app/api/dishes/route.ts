import { NextResponse } from "next/server";

import type { Dish, SemiFinishedProduct } from "@/lib/dish-types";
import { deleteDishesByIds, listDishes, listDishesPage, upsertDish } from "@/lib/dish-store";

function isIngredientAmounts(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return Object.values(value).every((entry) => {
    if (!entry || typeof entry !== "object") return false;
    const amount = entry as { quantity?: unknown; weight?: unknown };
    return typeof amount.quantity === "string" && typeof amount.weight === "string";
  });
}

function isSemiFinishedList(value: unknown): value is SemiFinishedProduct[] {
  if (value === undefined) return true;
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const row = item as Partial<SemiFinishedProduct>;
    return (
      typeof row.id === "string" &&
      typeof row.name === "string" &&
      Array.isArray(row.ingredientIds) &&
      row.ingredientIds.every((id) => typeof id === "string") &&
      isIngredientAmounts(row.ingredientAmounts) &&
      row.instructions !== undefined
    );
  });
}

function isDish(value: unknown): value is Dish {
  if (!value || typeof value !== "object") return false;
  const dish = value as Partial<Dish>;
  return (
    typeof dish.id === "string" &&
    typeof dish.name === "string" &&
    typeof dish.category === "string" &&
    (dish.dishType === undefined || typeof dish.dishType === "string") &&
    dish.instructions !== undefined &&
    dish.ingredients !== undefined &&
    isSemiFinishedList(dish.semiFinished)
  );
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const pageParam = url.searchParams.get("page");

    if (pageParam !== null) {
      const page = Number(pageParam);
      const pageSize = Number(url.searchParams.get("pageSize") ?? 10);
      const result = await listDishesPage({
        page: Number.isFinite(page) ? page : 1,
        pageSize: Number.isFinite(pageSize) ? pageSize : 10,
        query: url.searchParams.get("q") ?? "",
        category: url.searchParams.get("category") ?? "",
        dishType: url.searchParams.get("dishType") ?? "",
      });
      return NextResponse.json(result);
    }

    const dishes = await listDishes();
    return NextResponse.json({ dishes });
  } catch (error) {
    console.error("Failed to list dishes", error);
    return NextResponse.json({ error: "Không thể tải danh sách món ăn." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!isDish(body)) {
      return NextResponse.json({ error: "Dữ liệu món ăn không hợp lệ." }, { status: 400 });
    }
    const dish = await upsertDish(body);
    return NextResponse.json({ dish });
  } catch (error) {
    console.error("Failed to save dish", error);
    return NextResponse.json({ error: "Không thể lưu món ăn." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const body: unknown = await request.json();
    const ids = body && typeof body === "object" && Array.isArray((body as { ids?: unknown }).ids)
      ? (body as { ids: unknown[] }).ids.filter((id): id is string => typeof id === "string")
      : [];

    if (!ids.length) {
      return NextResponse.json({ error: "Chưa chọn món để xóa." }, { status: 400 });
    }

    const removedCount = await deleteDishesByIds(ids);
    return NextResponse.json({ removedCount });
  } catch (error) {
    console.error("Failed to delete dishes", error);
    return NextResponse.json({ error: "Không thể xóa món ăn." }, { status: 500 });
  }
}

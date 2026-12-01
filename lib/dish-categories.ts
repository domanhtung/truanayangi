/** Cooking method — stored in `dishes.category`. */
export const COOKING_METHODS = [
  "Xào",
  "Chiên",
  "Kho",
  "Hấp",
  "Luộc",
  "Nướng",
  "Rim",
  "Om",
  "Hầm",
  "Súp",
  "Nấu canh",
  "Trộn",
  "Áp chảo",
  "Khác",
] as const;

/** Dish kind — stored in `dishes.dish_type`. */
export const DISH_TYPES = [
  "Mỳ",
  "Cơm",
  "Phở",
  "Bún",
  "Bánh ngọt",
  "Bánh mặn",
  "Salad",
  "Đồ ăn nhanh",
  "Chè",
  "Sốt chấm",
  "Canh",
  "Lẩu",
  "Nem/Cuốn",
  "Đồ uống",
  "Khác",
] as const;

export type CookingMethod = (typeof COOKING_METHODS)[number];
export type DishType = (typeof DISH_TYPES)[number];

export type DishIngredient = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  weight: string;
  weightUnit: "g" | "kg" | "mg" | "ml" | "l";
};

export type InstructionsContent = string | Record<string, unknown>;

/** Portion of a dish ingredient used inside one semi-finished product. */
export type SemiFinishedIngredientAmount = {
  quantity: string;
  weight: string;
};

export type SemiFinishedProduct = {
  id: string;
  name: string;
  ingredientIds: string[];
  /** Amounts keyed by ingredient id; must not exceed the parent ingredient amounts. */
  ingredientAmounts?: Record<string, SemiFinishedIngredientAmount>;
  instructions: InstructionsContent;
};

export type Dish = {
  id: string;
  name: string;
  /** Cooking method (Xào, Kho, …). */
  category: string;
  /** Dish kind (Cơm, Phở, Chè, …). */
  dishType?: string;
  ingredients: string | DishIngredient[];
  previousIngredients?: string;
  semiFinished?: SemiFinishedProduct[];
  instructions: InstructionsContent;
  minutes: string;
  servings?: string;
  baseServings?: number;
  notes: string;
};

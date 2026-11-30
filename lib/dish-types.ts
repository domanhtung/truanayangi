export type DishIngredient = {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  weight: string;
  weightUnit: "g" | "kg" | "mg";
};

export type InstructionsContent = string | Record<string, unknown>;

export type SemiFinishedProduct = {
  id: string;
  name: string;
  ingredientIds: string[];
  instructions: InstructionsContent;
};

export type Dish = {
  id: string;
  name: string;
  category: string;
  ingredients: string | DishIngredient[];
  previousIngredients?: string;
  semiFinished?: SemiFinishedProduct[];
  instructions: InstructionsContent;
  minutes: string;
  servings?: string;
  baseServings?: number;
  notes: string;
};

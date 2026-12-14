// Cooking from what you already have, rather than shopping for what you chose.
//
// The grocery list answers "I picked these meals, what am I missing?". This
// answers the question the other way round, which is the one you ask at six
// o'clock with the fridge open: of everything I know how to cook, what can I
// make right now? Same ingredients, same sub-recipe expansion — read from the
// other end.

import type { InventoryItem, Recipe } from "./types";

/** What one recipe needs, in the food's own units, sub-recipes folded in. */
export function recipeNeeds(
  recipe: Recipe,
  recipes: Recipe[],
  servings?: number,
): Record<string, number> {
  const need: Record<string, number> = {};
  const walk = (r: Recipe, factor: number, seen: Set<string>) => {
    for (const ing of r.ingredients) {
      need[ing.foodId] = (need[ing.foodId] ?? 0) + ing.quantity * factor;
    }
    for (const comp of r.components ?? []) {
      if (seen.has(comp.recipeId) || comp.recipeId === r.id) continue;
      const sub = recipes.find((x) => x.id === comp.recipeId);
      if (!sub) continue;
      walk(sub, (comp.servings * factor) / (sub.servings || 1), new Set(seen).add(r.id));
    }
  };
  walk(recipe, (servings ?? recipe.servings) / (recipe.servings || 1), new Set());
  return need;
}

/** One thing a recipe wants more of than the kitchen holds. */
export interface Shortfall {
  foodId: string;
  need: number;
  have: number;
}

export interface Cookability {
  /** Ingredients the kitchen can cover in full. */
  ready: number;
  /** Ingredients the recipe needs at all. */
  lines: number;
  /** `ready / lines`, 0 when the recipe lists nothing. */
  share: number;
  /** True when every ingredient is in stock in the amount needed. */
  canCook: boolean;
  /** What is short, the biggest gap first. */
  missing: Shortfall[];
}

/**
 * How much of a recipe the kitchen can cover right now.
 *
 * Counted by ingredient rather than by weight: being handed "you have 94% of
 * this" when the 6% is the chicken helps nobody. Three of four ingredients in
 * stock is three of four, and `missing` names the fourth.
 */
export function cookability(
  recipe: Recipe,
  recipes: Recipe[],
  inventory: InventoryItem[],
  servings?: number,
): Cookability {
  const need = recipeNeeds(recipe, recipes, servings);
  const have = (id: string) => inventory.find((i) => i.foodId === id)?.quantity ?? 0;

  const lines = Object.keys(need).length;
  const missing: Shortfall[] = [];
  let ready = 0;

  for (const [foodId, wanted] of Object.entries(need)) {
    const stock = have(foodId);
    // A hair under is not short: quantities here are floats, and telling
    // someone they cannot cook over a thousandth of an ounce is nonsense.
    if (stock + 1e-6 >= wanted) ready++;
    else missing.push({ foodId, need: wanted, have: stock });
  }

  // Biggest gap first, and ties broken by name rather than left to the order
  // the ingredients happened to be entered in — two things equally short
  // should not swap places in the list from one render to the next.
  missing.sort(
    (a, b) => b.need - b.have - (a.need - a.have) || a.foodId.localeCompare(b.foodId),
  );
  return {
    ready,
    lines,
    share: lines === 0 ? 0 : ready / lines,
    canCook: lines > 0 && missing.length === 0,
    missing,
  };
}

/**
 * Recipes in the order the pantry recommends them.
 *
 * Closest to cookable first, and among equals the one needing fewest things —
 * a recipe one onion short should beat one that is short of four.
 */
export function byPantryFirst(
  recipes: Recipe[],
  all: Recipe[],
  inventory: InventoryItem[],
): { recipe: Recipe; cook: Cookability }[] {
  return recipes
    .map((recipe) => ({ recipe, cook: cookability(recipe, all, inventory) }))
    .sort(
      (a, b) =>
        b.cook.share - a.cook.share ||
        a.cook.missing.length - b.cook.missing.length ||
        a.recipe.name.localeCompare(b.recipe.name),
    );
}

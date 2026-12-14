// What the kitchen can cook right now.

import { cookability, recipeNeeds, byPantryFirst } from "../src/lib/pantry";
import type { InventoryItem, Recipe } from "../src/lib/types";

let failures = 0;
function check(name: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { failures++; console.log(`FAIL ${name}\n  got  ${g}\n  want ${w}`); }
  else console.log(`ok   ${name}`);
}

const r = (over: Partial<Recipe> & { id: string; name: string }): Recipe => ({
  servings: 4, ingredients: [], steps: [], category: "dinner", ...over,
});

const rice = r({ id: "rice", name: "Rice", servings: 4,
  ingredients: [{ foodId: "f_rice", quantity: 2 }, { foodId: "f_oil", quantity: 1 }] });
const taco = r({ id: "taco", name: "Taco", servings: 4,
  ingredients: [{ foodId: "f_beef", quantity: 16 }, { foodId: "f_onion", quantity: 1 }],
  components: [{ recipeId: "rice", servings: 2 }] });
const all = [rice, taco];
const stock = (o: Record<string, number>): InventoryItem[] =>
  Object.entries(o).map(([foodId, quantity]) => ({ foodId, quantity }));

// A sub-recipe's ingredients count as the parent's, scaled by servings used.
// 2 of rice's 4 servings = half of 2 cups and half of 1 tbsp.
check("needs fold in sub-recipes", recipeNeeds(taco, all),
  { f_beef: 16, f_onion: 1, f_rice: 1, f_oil: 0.5 });

// Scaling the whole recipe scales everything under it.
check("needs scale with servings", recipeNeeds(taco, all, 8),
  { f_beef: 32, f_onion: 2, f_rice: 2, f_oil: 1 });

check("everything in stock cooks",
  (() => { const c = cookability(rice, all, stock({ f_rice: 5, f_oil: 3 }));
    return [c.canCook, c.ready, c.lines]; })(), [true, 2, 2]);

check("exactly enough still cooks",
  cookability(rice, all, stock({ f_rice: 2, f_oil: 1 })).canCook, true);

check("one short does not cook",
  (() => { const c = cookability(rice, all, stock({ f_rice: 2, f_oil: 0.5 }));
    return [c.canCook, c.ready, c.missing.map((m) => m.foodId)]; })(),
  [false, 1, ["f_oil"]]);

check("nothing in stock is all missing",
  cookability(taco, all, []).missing.length, 4);

// Biggest gap first, so the headline shortfall is the one named. Oil and
// onion are both half short, so they fall back to name order rather than to
// whichever was typed in first.
check("missing is ordered by how short, ties by name",
  cookability(taco, all, stock({ f_onion: 0.5 })).missing.map((m) => m.foodId),
  ["f_beef", "f_rice", "f_oil", "f_onion"]);

// Float quantities must not make an exact match read as short.
check("float slop is not a shortfall",
  cookability(r({ id: "x", name: "X", servings: 3,
    ingredients: [{ foodId: "a", quantity: 1 }] }), [], stock({ a: 1 / 3 * 3 })).canCook, true);

check("a recipe with no ingredients cannot be cooked",
  cookability(r({ id: "e", name: "Empty" }), [], stock({ a: 1 })).canCook, false);

// Closest first; ties broken by fewest missing, then by name.
check("pantry order puts the cookable first",
  byPantryFirst(all, all, stock({ f_rice: 9, f_oil: 9 })).map((x) => x.recipe.name),
  ["Rice", "Taco"]);

console.log(failures === 0 ? "\nall passed" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);

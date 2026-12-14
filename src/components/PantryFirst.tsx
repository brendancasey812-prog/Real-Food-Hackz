"use client";

import { useMemo, useState } from "react";
import { ChefHat, ChevronDown } from "lucide-react";
import { byPantryFirst } from "@/lib/pantry";
import { foodById } from "@/lib/store";
import { useApp } from "@/lib/store";
import type { InventoryItem, Recipe } from "@/lib/types";

/**
 * What you could cook right now, asked of the fridge rather than of you.
 *
 * The rest of the app runs one way: pick the meals, and it works out what you
 * are missing. This runs the other way, which is the question you actually
 * have at six o'clock — of everything I know how to cook, what is already in
 * the kitchen? Recipes you can make in full come first; behind them, the ones
 * a single ingredient away, which are the useful ones to be told about.
 */
export function PantryFirst({
  recipes, allRecipes, inventory, onOpen,
}: {
  recipes: Recipe[];
  allRecipes: Recipe[];
  inventory: InventoryItem[];
  onOpen: (id: string) => void;
}) {
  const foods = useApp((s) => s.foods);
  const [open, setOpen] = useState(true);

  const { ready, nearly } = useMemo(() => {
    const ranked = byPantryFirst(recipes, allRecipes, inventory);
    return {
      ready: ranked.filter((x) => x.cook.canCook),
      // One ingredient away is a shopping trip you might already be making.
      nearly: ranked.filter((x) => !x.cook.canCook && x.cook.missing.length === 1),
    };
  }, [recipes, allRecipes, inventory]);

  // Nothing to say until the kitchen has something in it.
  if (ready.length === 0 && nearly.length === 0) return null;

  const name = (id: string) => foodById(foods, id)?.name ?? "something";

  return (
    <section className="mb-5 overflow-hidden rounded-2xl border border-accent bg-accent-wash">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-4 py-3 text-left"
      >
        <ChefHat size={17} className="shrink-0 text-accent-soft" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-ink">
            {ready.length > 0
              ? `${ready.length} ${ready.length === 1 ? "recipe" : "recipes"} you can cook now`
              : "Nothing quite cookable yet"}
          </span>
          <span className="block text-[11px] text-muted">
            from what is in your kitchen
            {nearly.length > 0 &&
              ` · ${nearly.length} ${nearly.length === 1 ? "is" : "are"} one ingredient away`}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="space-y-1.5 px-3 pb-3">
          {ready.map(({ recipe, cook }) => (
            <button
              key={recipe.id}
              onClick={() => onOpen(recipe.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-page px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-3"
            >
              <span className="min-w-0 truncate font-medium text-ink">{recipe.name}</span>
              <span className="shrink-0 text-xs font-medium text-accent-soft">
                all {cook.lines} in stock
              </span>
            </button>
          ))}
          {nearly.map(({ recipe, cook }) => (
            <button
              key={recipe.id}
              onClick={() => onOpen(recipe.id)}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-line bg-page px-3 py-2.5 text-left text-sm transition-colors hover:bg-surface-3"
            >
              <span className="min-w-0 truncate text-ink-2">{recipe.name}</span>
              <span className="shrink-0 text-xs text-warn-soft">
                needs {name(cook.missing[0].foodId).toLowerCase()}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

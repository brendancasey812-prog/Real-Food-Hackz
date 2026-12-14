"use client";

import { Flame, Users, Trash2, PenLine, DollarSign } from "lucide-react";
import { recipeCaloriesPerServing } from "@/lib/store";
import { recipeCostPerServing, fmtMoney } from "@/lib/cost";
import { useApp } from "@/lib/store";
import type { Food, Recipe } from "@/lib/types";

/**
 * A recipe as one line.
 *
 * The cards are lovely and take a third of a screen each, so a cookbook of
 * thirty is a lot of scrolling to find the one you meant. This is the same
 * recipe and the same facts — servings, calories, cost — laid out to be read
 * down a column rather than browsed, with edit and delete where they are on
 * the card.
 */
export function RecipeRow({
  recipe: r, foods, recipes, onOpen, onEdit, onRemove,
}: {
  recipe: Recipe;
  foods: Food[];
  recipes: Recipe[];
  onOpen: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const { prices, selectedStoreId } = useApp();
  const cal = recipeCaloriesPerServing(r, foods, recipes);
  const cost = recipeCostPerServing(r, recipes, prices, selectedStoreId);

  return (
    <div className="flex items-center gap-2 rounded-xl border border-line bg-page px-3 py-2 transition-colors hover:bg-surface-3">
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
          <span className="flex items-center gap-3 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1">
              <Users size={11} /> {r.servings}
            </span>
            <span className="inline-flex items-center gap-1 text-cal-soft">
              <Flame size={11} /> {cal.toLocaleString()} cal
            </span>
            {cost.priced > 0 && (
              <span className="inline-flex items-center gap-0.5 text-accent-soft">
                <DollarSign size={11} />
                {fmtMoney(cost.cost).replace("$", "")}
              </span>
            )}
          </span>
        </span>
      </button>
      <button
        onClick={onEdit}
        aria-label={`Edit ${r.name}`}
        className="shrink-0 rounded-lg p-1.5 text-muted hover:bg-surface-3 hover:text-ink"
      >
        <PenLine size={14} />
      </button>
      <button
        onClick={onRemove}
        aria-label={`Delete ${r.name}`}
        className="shrink-0 rounded-lg p-1.5 text-faint hover:bg-danger/10 hover:text-danger-soft"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

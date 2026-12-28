"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  AppData,
  CalendarEvent,
  HouseholdMode,
  Member,
  Food,
  Macros,
  MealCardStyle,
  PlannedMeal,
  PriceQuote,
  PriceLogEntry,
  Recipe,
  ScannedItem,
  Store,
  HomeLocation
} from "./types";
import { seedData } from "./seed";
import { byShelfOrder } from "./foodcat";
import { normalizeName, mapCategory, unitForNewFood, convertToUnit } from "./receipt";
import { classifyByName } from "./foodclass";
import { BASE_STORE_ID, BEST_STORE_ID } from "./cost";

/**
 * Take recipes out of the app and leave nothing dangling.
 *
 * A recipe is referenced from two places besides the Cookbook — the days it is
 * planned on, and any recipe that folds it in as a component — so removing one
 * anywhere means removing it in all three, or a meal points at a dish that no
 * longer exists.
 */
function dropRecipes(
  s: { recipes: Recipe[]; plan: PlannedMeal[] },
  ids: string[],
): { recipes: Recipe[]; plan: PlannedMeal[] } {
  if (ids.length === 0) return { recipes: s.recipes, plan: s.plan };
  const gone = new Set(ids);
  return {
    recipes: s.recipes
      .filter((r) => !gone.has(r.id))
      .map((r) =>
        r.components?.some((c) => gone.has(c.recipeId))
          ? { ...r, components: r.components.filter((c) => !gone.has(c.recipeId)) }
          : r,
      ),
    plan: s.plan.filter((p) => !gone.has(p.recipeId)),
  };
}

interface Totals extends Macros {
  calories: number;
}

interface AppState extends AppData {
  setInventory: (foodId: string, quantity: number) => void;
  addFood: (food: Food, startQty?: number) => void;
  updateFood: (foodId: string, patch: Partial<Food>) => void;
  removeFood: (foodId: string) => void;
  /** Move a food up or down the shelf it sits on. */
  moveFood: (foodId: string, delta: -1 | 1) => void;
  /** How many foods per shelf row; null lets the screen decide. */
  setTilesPerRow: (n: number | null) => void;
  /** Grid of tiles and cards, or a plain list of rows. */
  setLayout: (l: "grid" | "inline") => void;
  /** How Meal Plan V2 draws each card: photo, text, or emoji. */
  setMealCardStyle: (style: MealCardStyle) => void;
  addRecipe: (recipe: Recipe, newFoods?: Food[]) => void;
  updateRecipe: (recipe: Recipe) => void;
  removeRecipe: (id: string) => void;
  addPlannedMeal: (meal: PlannedMeal) => void;
  updatePlannedMeal: (id: string, patch: Partial<PlannedMeal>) => void;
  removePlannedMeal: (id: string) => void;
  /** Wipe every planned meal on the given dates. Returns how many were removed. */
  clearMeals: (dates: string[]) => number;
  addEvent: (event: CalendarEvent) => void;
  updateEvent: (id: string, patch: Partial<CalendarEvent>) => void;
  removeEvent: (id: string) => void;
  addManualGrocery: (foodId: string, quantity: number) => void;
  removeManualGrocery: (id: string) => void;
  setGoals: (patch: Partial<AppData["goals"]>) => void;
  setProfile: (patch: Partial<AppData["profile"]>) => void;
  setHouseholdMode: (mode: HouseholdMode) => void;
  addMember: (member: Member) => void;
  updateMember: (id: string, patch: Partial<Member>) => void;
  removeMember: (id: string) => void;
  setFocusAreas: (focusAreas: AppData["focusAreas"]) => void;
  addStore: (store: Store) => void;
  updateStore: (id: string, patch: Partial<Store>) => void;
  removeStore: (id: string) => void;
  selectStore: (id: string) => void;
  /** Set (or clear, with null) the unit price of a food at a store. */
  setPrice: (storeId: string, foodId: string, pricePerUnit: number | null) => void;
  /** Copy every base price onto a store, as a starting point to tweak. */
  seedStorePricesFromBase: (storeId: string) => number;
  /** File live-source quotes in the cache, replacing any for the same food. */
  cacheQuotes: (quotes: PriceQuote[]) => void;
  /** Adopt cached quotes as the store's actual prices; returns how many. */
  applyQuotes: (storeId: string, foodIds?: string[]) => number;
  /** Forget cached quotes — all of them, or one store's. */
  clearQuotes: (storeId?: string) => void;
  setHome: (patch: Partial<HomeLocation>) => void;
  /** Merge receipt-scanned items into the kitchen; returns a summary. */
  commitScan: (items: ScannedItem[]) => { merged: number; added: number; skipped: number };
  resetToSeed: () => void;
}

/** How many changes are kept per food per shop. */
const LOG_PER_PRICE = 60;

/**
 * Keep the log from growing without end.
 *
 * Only the pair just written is trimmed, so a food priced every week for
 * years costs nothing to the others. Sixty changes is far more history than
 * anyone reads and still small enough to sit in a browser's storage with the
 * rest of the kitchen.
 */
function trimLog(
  log: PriceLogEntry[],
  storeId: string,
  foodId: string,
): PriceLogEntry[] {
  const mine = log.filter((e) => e.storeId === storeId && e.foodId === foodId);
  if (mine.length <= LOG_PER_PRICE) return log;
  const drop = new Set(mine.slice(0, mine.length - LOG_PER_PRICE).map((e) => e.id));
  return log.filter((e) => !drop.has(e.id));
}

const uid = () => Math.random().toString(36).slice(2, 10);

export const newId = uid;

/** A new household member seeded from the primary user's goals. */
export function blankMember(name: string, goals: AppData["goals"]): Member {
  return {
    id: uid(),
    name,
    heightIn: 66,
    weightLb: 150,
    age: 30,
    goals: { ...goals }
  };
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      ...seedData,

      setInventory: (foodId, quantity) =>
        set((s) => {
          const exists = s.inventory.find((i) => i.foodId === foodId);
          const inventory = exists
            ? s.inventory.map((i) =>
                i.foodId === foodId ? { ...i, quantity: Math.max(0, quantity) } : i,
              )
            : [...s.inventory, { foodId, quantity: Math.max(0, quantity) }];
          return { inventory };
        }),

      removeFood: (foodId) =>
        set((s) => {
          // Strip the food out of every recipe that used it first, so the
          // question of which recipes are left standing is asked of what
          // remains, not of what used to be there.
          const recipes = s.recipes.map((r) =>
            r.ingredients.some((ing) => ing.foodId === foodId)
              ? { ...r, ingredients: r.ingredients.filter((ing) => ing.foodId !== foodId) }
              : r,
          );
          // A single-food recipe is only a wrapper letting one apple be planned
          // like a dish. With the food gone there is nothing left of it, so it
          // goes too — a real recipe stays, even emptied, because it is yours.
          const orphaned = recipes
            .filter((r) => r.single && r.ingredients.length === 0)
            .map((r) => r.id);

          return {
            foods: s.foods.filter((f) => f.id !== foodId),
            inventory: s.inventory.filter((i) => i.foodId !== foodId),
            manualGroceries: s.manualGroceries.filter((m) => m.foodId !== foodId),
            history: s.history.filter((h) => h.foodId !== foodId),
            prices: s.prices.filter((pr) => pr.foodId !== foodId),
            priceQuotes: (s.priceQuotes ?? []).filter((q) => q.foodId !== foodId),
            ...dropRecipes({ ...s, recipes }, orphaned),
          };
        }),

      setTilesPerRow: (n) =>
        set({ tilesPerRow: n == null ? null : Math.max(1, Math.min(12, Math.round(n))) }),

      setLayout: (layout) => set({ layout }),

      setMealCardStyle: (style) => set({ mealCardStyle: style }),

      addFood: (food, startQty = 0) =>
        set((s) => {
          if (s.foods.some((f) => f.id === food.id)) return s;
          return {
            foods: [...s.foods, food],
            inventory: [...s.inventory, { foodId: food.id, quantity: Math.max(0, startQty) }]
          };
        }),

      /**
       * Swap a food with its neighbour on the same shelf.
       *
       * Positions are only written for the shelf being rearranged, and only
       * when it is first touched — until then every food is unordered and
       * sorts by name, which is the right default for a hundred of them.
       */
      moveFood: (foodId, delta) =>
        set((s) => {
          const food = s.foods.find((f) => f.id === foodId);
          if (!food) return s;

          const shelf = s.foods
            .filter((f) => f.location === food.location && f.category === food.category)
            .sort(byShelfOrder);
          const from = shelf.findIndex((f) => f.id === foodId);
          const to = from + delta;
          if (from < 0 || to < 0 || to >= shelf.length) return s;

          const reordered = [...shelf];
          [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
          const position = new Map(reordered.map((f, i) => [f.id, i]));

          return {
            foods: s.foods.map((f) =>
              position.has(f.id) ? { ...f, order: position.get(f.id) } : f,
            ),
          };
        }),

      updateFood: (foodId, patch) =>
        set((s) => ({
          foods: s.foods.map((f) => (f.id === foodId ? { ...f, ...patch } : f))
        })),

      addRecipe: (recipe, newFoods = []) =>
        set((s) => {
          const freshFoods = newFoods.filter(
            (nf) => !s.foods.some((f) => f.id === nf.id),
          );
          return {
            foods: [...s.foods, ...freshFoods],
            inventory: [
              ...s.inventory,
              ...freshFoods.map((f) => ({ foodId: f.id, quantity: 0 })),
            ],
            recipes: [...s.recipes, recipe]
          };
        }),

      updateRecipe: (recipe) =>
        set((s) => ({
          recipes: s.recipes.map((r) => (r.id === recipe.id ? recipe : r))
        })),

      removeRecipe: (id) => set((s) => dropRecipes(s, [id])),

      addPlannedMeal: (meal) => set((s) => ({ plan: [...s.plan, meal] })),

      updatePlannedMeal: (id, patch) =>
        set((s) => ({ plan: s.plan.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

      clearMeals: (dates) => {
        const drop = new Set(dates);
        const before = get().plan.length;
        set((s) => ({ plan: s.plan.filter((m) => !drop.has(m.date)) }));
        return before - get().plan.length;
      },

      removePlannedMeal: (id) =>
        set((s) => ({ plan: s.plan.filter((p) => p.id !== id) })),

      addEvent: (event) => set((s) => ({ events: [...(s.events ?? []), event] })),

      updateEvent: (id, patch) =>
        set((s) => ({ events: (s.events ?? []).map((e) => (e.id === id ? { ...e, ...patch } : e)) })),

      removeEvent: (id) =>
        set((s) => ({ events: (s.events ?? []).filter((e) => e.id !== id) })),

      addManualGrocery: (foodId, quantity) =>
        set((s) => ({
          manualGroceries: [
            ...s.manualGroceries,
            { id: uid(), foodId, quantity: Math.max(0, quantity) },
          ]
        })),

      removeManualGrocery: (id) =>
        set((s) => ({
          manualGroceries: s.manualGroceries.filter((m) => m.id !== id)
        })),

      setGoals: (patch) => set((s) => ({ goals: { ...s.goals, ...patch } })),

      setProfile: (patch) => set((s) => ({ profile: { ...s.profile, ...patch } })),

      setFocusAreas: (focusAreas) => set({ focusAreas }),

      setHouseholdMode: (mode) =>
        set((s) => {
          // Couple means exactly one other person; trim or seed to match so the
          // dashboard totals can't disagree with the chosen mode.
          if (mode === "individual") return { householdMode: mode, members: [] };
          const members = s.members ?? [];
          if (mode === "couple") {
            return {
              householdMode: mode,
              members: members.length ? [members[0]] : [blankMember("Partner", s.goals)]
            };
          }
          return { householdMode: mode, members: members.length ? members : [blankMember("Member 2", s.goals)] };
        }),

      addMember: (member) => set((s) => ({ members: [...(s.members ?? []), member] })),

      updateMember: (id, patch) =>
        set((s) => ({ members: (s.members ?? []).map((m) => (m.id === id ? { ...m, ...patch } : m)) })),

      removeMember: (id) => set((s) => ({ members: (s.members ?? []).filter((m) => m.id !== id) })),

      addStore: (store) => set((s) => ({ stores: [...(s.stores ?? []), store] })),

      updateStore: (id, patch) =>
        set((s) => ({
          stores: (s.stores ?? []).map((st) => (st.id === id ? { ...st, ...patch } : st))
        })),

      removeStore: (id) =>
        set((s) => ({
          stores: (s.stores ?? []).filter((st) => st.id !== id),
          // Drop that store's prices, and fall back to base prices if it was selected.
          prices: (s.prices ?? []).filter((pr) => pr.storeId !== id),
          selectedStoreId: s.selectedStoreId === id ? BASE_STORE_ID : s.selectedStoreId
        })),

      selectStore: (id) => set({ selectedStoreId: id }),

      setPrice: (storeId, foodId, pricePerUnit) =>
        set((s) => {
          const prices = s.prices ?? [];
          const was = prices.find((pr) => pr.storeId === storeId && pr.foodId === foodId);
          const rest = prices.filter((pr) => !(pr.storeId === storeId && pr.foodId === foodId));
          if (pricePerUnit == null || !Number.isFinite(pricePerUnit) || pricePerUnit < 0) {
            return { prices: rest };
          }
          const value = Math.round(pricePerUnit * 1e4) / 1e4;

          // Every change is written down as it happens, because this is the
          // only chance: the row below is about to be overwritten, and a
          // price nobody recorded when it moved cannot be recovered after.
          // Typing the same number again is not a change and leaves no entry,
          // or editing a field would fill the log with its own keystrokes.
          const changed = !was || was.pricePerUnit !== value;
          const log = changed
            ? [
                ...(s.priceLog ?? []),
                { id: uid(), storeId, foodId, pricePerUnit: value, at: new Date().toISOString() },
              ]
            : (s.priceLog ?? []);

          return {
            prices: [
              ...rest,
              {
                storeId,
                foodId,
                pricePerUnit: value,
                updatedAt: new Date().toISOString().slice(0, 10)
              },
            ],
            priceLog: trimLog(log, storeId, foodId),
          };
        }),

      cacheQuotes: (quotes) =>
        set((s) => {
          const fresh = new Set(quotes.map((q) => `${q.storeId}|${q.foodId}`));
          return {
            priceQuotes: [
              ...(s.priceQuotes ?? []).filter((q) => !fresh.has(`${q.storeId}|${q.foodId}`)),
              ...quotes,
            ],
          };
        }),

      /**
       * Turn quotes into prices. Deliberately a separate step from fetching:
       * a lookup should never silently overwrite a number the user set, so
       * adopting one is always something they do.
       */
      applyQuotes: (storeId, foodIds) => {
        const s = get();
        const wanted = foodIds ? new Set(foodIds) : null;
        const usable = (s.priceQuotes ?? []).filter(
          (q) =>
            q.storeId === storeId &&
            q.available &&
            q.pricePerUnit != null &&
            q.pricePerUnit > 0 &&
            (!wanted || wanted.has(q.foodId)),
        );
        if (usable.length === 0) return 0;
        const taken = new Set(usable.map((q) => q.foodId));
        set((st) => ({
          prices: [
            ...(st.prices ?? []).filter(
              (pr) => !(pr.storeId === storeId && taken.has(pr.foodId)),
            ),
            ...usable.map((q) => ({
              storeId,
              foodId: q.foodId,
              pricePerUnit: q.pricePerUnit as number,
              updatedAt: q.lastRefreshed,
              zip: q.zip,
              source: q.source,
            })),
          ],
        }));
        return usable.length;
      },

      clearQuotes: (storeId) =>
        set((s) => ({
          priceQuotes: storeId
            ? (s.priceQuotes ?? []).filter((q) => q.storeId !== storeId)
            : [],
        })),

      seedStorePricesFromBase: (storeId) => {
        const s = get();
        if (storeId === BASE_STORE_ID) return 0;
        const prices = s.prices ?? [];
        const today = new Date().toISOString().slice(0, 10);
        const existing = new Set(
          prices.filter((pr) => pr.storeId === storeId).map((pr) => pr.foodId),
        );
        const copied = prices
          .filter((pr) => pr.storeId === BASE_STORE_ID && !existing.has(pr.foodId))
          .map((pr) => ({ ...pr, storeId, updatedAt: today }));
        if (copied.length) set({ prices: [...prices, ...copied] });
        return copied.length;
      },

      setHome: (patch) => set((s) => ({ home: { ...s.home, ...patch } })),

      commitScan: (items) => {
        const s = get();
        const foods = [...s.foods];
        const inventory = [...s.inventory];
        const history = [...s.history];
        const today = new Date().toISOString().slice(0, 10);
        let merged = 0, added = 0, skipped = 0;

        for (const item of items) {
          const norm = normalizeName(item.food);
          const existing = foods.find((f) => normalizeName(f.name) === norm);

          if (existing) {
            // Always log the original scanned quantity/unit for traceability.
            history.push({ id: uid(), foodId: existing.id, date: today, quantity: item.quantity, unit: item.unit, source: "receipt_scan" });

            const add = convertToUnit(item.quantity, item.unit, existing.unit);
            if (add != null) {
              const idx = inventory.findIndex((i) => i.foodId === existing.id);
              if (idx >= 0) inventory[idx] = { ...inventory[idx], quantity: Math.round((inventory[idx].quantity + add) * 100) / 100 };
              else inventory.push({ foodId: existing.id, quantity: add });
              merged++;
            } else {
              skipped++; // unit families don't match — logged, but stock left unchanged
            }

            if (item.variant) {
              const parts = new Set((existing.notes ?? "").split(",").map((x) => x.trim()).filter(Boolean));
              parts.add(item.variant);
              const fi = foods.findIndex((f) => f.id === existing.id);
              foods[fi] = { ...existing, notes: Array.from(parts).join(", ") };
            }
          } else {
            const id = uid();
            const map = mapCategory(item.category, item.food);
            const unit = unitForNewFood(item.unit);
            const qty = convertToUnit(item.quantity, item.unit, unit) ?? item.quantity;
            foods.push({
              id, name: item.food, unit, caloriesPerUnit: 0, protein: 0, carbs: 0, fat: 0,
              location: map.location, category: map.category,
              source: "receipt_scan", notes: item.variant || undefined
            });
            inventory.push({ foodId: id, quantity: qty });
            history.push({ id: uid(), foodId: id, date: today, quantity: item.quantity, unit: item.unit, source: "receipt_scan" });
            added++;
          }
        }

        set({ foods, inventory, history });
        return { merged, added, skipped };
      },

      resetToSeed: () => set({ ...seedData })
    }),
    {
      name: "mealplan-store-v6",
      // Bump whenever seed content is added that existing data should receive —
      // zustand only runs `migrate` when the stored version differs.
      version: 12,
      // Preserve the user's own data across app updates; only fill in missing
      // defaults and restore items that earlier resets dropped.
      migrate: (persisted) => {
        const s = persisted as Partial<AppData> | undefined;
        if (!s || !Array.isArray(s.foods)) return persisted as AppData;
        // Everything the app ships that this copy predates.
        const { foods: filled, inventory, recipes, plan } = withShippedContent({
          foods: s.foods as Food[],
          inventory: s.inventory ?? [],
          recipes: s.recipes ?? [],
          plan: s.plan ?? [],
        });
        const foods = [...filled];
        // Re-file everything the app itself categorised. Foods we ship know
        // where they belong; foods a receipt invented were only ever placed by
        // its four coarse buckets, so their names get a second reading. A food
        // the user typed in by hand is left exactly as they filed it.
        for (let i = 0; i < foods.length; i++) {
          const f = foods[i];
          const shipped = seedData.foods.find((sf) => sf.id === f.id);
          if (shipped) {
            if (f.category !== shipped.category || f.location !== shipped.location) {
              foods[i] = { ...f, category: shipped.category, location: shipped.location };
            }
            continue;
          }
          if (f.source !== "receipt_scan") continue;
          const placed = classifyByName(f.name);
          if (placed && placed.category !== f.category) {
            foods[i] = { ...f, category: placed.category, location: placed.location };
          }
        }
        return {
          ...seedData,
          ...s,
          foods,
          inventory,
          recipes,
          // The remapped plan, not s.plan — retired snacks have moved.
          plan,
          events: s.events ?? [],
          history: s.history ?? [],
          manualGroceries: s.manualGroceries ?? [],
          goals: { ...seedData.goals, ...(s.goals ?? {}) },
          profile: { ...seedData.profile, ...(s.profile ?? {}) },
          focusAreas: s.focusAreas ?? seedData.focusAreas,
          householdMode: s.householdMode ?? "individual",
          members: s.members ?? [],
          // Costs & stores arrived in v2 — existing users get the seed base
          // prices and an empty store list, keeping any they already had.
          stores: s.stores ?? [],
          priceQuotes: s.priceQuotes ?? [],
          prices: s.prices?.length ? s.prices : seedData.prices,
          // Anyone still on the default costs against the cheapest shop now
          // that more than one can be priced; a store they picked is theirs.
          selectedStoreId:
            !s.selectedStoreId || s.selectedStoreId === BASE_STORE_ID
              ? BEST_STORE_ID
              : s.selectedStoreId,
          home: { ...seedData.home, ...(s.home ?? {}) }
        } as AppData;
      }
    },
  ),
);

// ---- Shipped content ----

/**
 * Foods the app has shipped since the first release, with what to put on hand
 * when one is restored. A new recipe does not mean a full fridge, so these
 * start at zero — the frozen strawberries are the one exception, restored to
 * the two bags an early reset dropped.
 */
const SHIPPED_FOODS: Record<string, number> = {
  frozenstrawberries: 2,
  spaghetti: 0, panko: 0, boursin: 0, crushedtomatoes: 0, mozzarellaballs: 0,
  salt: 0, blackpepper: 0,
  shallot: 0, garlicpowder: 0, onionpowder: 0, paprika: 0, cumin: 0,
  chiliflakes: 0, oregano: 0, italianseasoning: 0, turmeric: 0, bayleaf: 0,
  vanilla: 0, basil: 0, cilantro: 0, parsley: 0, ginger: 0, soysauce: 0,
  dijon: 0, ketchup: 0,
  jerky: 0, naan: 0, cabbage: 0, fruitstrip: 0,
  pizzadough: 0, mozzarella: 0, pepperoni: 0,
};

/**
 * Snack cards that bundled several things you pick up separately — a string
 * cheese, some crackers and an apple were never one recipe. Each maps to the
 * individual item a meal planned from it becomes. Composed dishes are not in
 * here: a burrito bowl or a stir-fry is one thing you cook, not a bundle.
 */
const RETIRED_RECIPES: Record<string, string> = {
  "tue-s": "proteinshake-s",      // Protein Shake & Apple
  "wed-s": "stringcheese-s",      // String Cheese, Crackers & Apple
  "thu-s": "cottagecheese-s",     // Cottage Cheese & Pineapple
  "fri-s": "proteinshake-s",      // Protein Shake & Almond Butter
  "sat-s": "apple-s",             // Apple & Peanut Butter
  "sun-s": "greekyogurt-s",       // Greek Yogurt & Granola
  "wed-e": "greekyogurt-s",       // Greek Yogurt w/ Honey
  "mon-e": "cottagecheese-s",     // Cottage Cheese (bedtime)
  "tue-e": "walnuts-s",           // Handful of Walnuts
  "thu-e": "trailmix-s",          // Trail Mix
  "fri-e": "greekyogurt-s",       // Greek Yogurt
  "sat-e": "nuts-s",              // Mixed Nuts
  "sun-e": "cottagecheese-s",     // Cottage Cheese
};

/** Recipes the app has shipped since the first release. */
const SHIPPED_RECIPES = [
  "overnight-oats", "corn-egg-breakfast", "boursin-pasta-meatballs",
  "berries-yogurt-b",
  "banana-s", "jerky-s", "fruitstrip-s", "nuts-s",
  "chicken-salad-l", "steak-salad-l", "steak-rice-l",
  "chicken-naan-l", "steak-naan-l",
  "chicken-rice-l", "chicken-noodles-l", "steak-noodles-l",
  "chicken-potato-greenbeans-d", "steak-rice-broccoli-d",
  "chicken-sweetpotato-cabbage-d", "beef-potato-cabbage-d",
  "pizza-night-d",
  "apple-s", "banana-s", "pineapple-s", "greekyogurt-s", "cottagecheese-s",
  "stringcheese-s", "crackers-s", "granola-s", "peanutbutter-s",
  "almondbutter-s", "walnuts-s", "trailmix-s", "proteinshake-s",
  "jerky-s", "fruitstrip-s", "nuts-s",
];

/**
 * These two shipped with estimated nutrition for a day before the brands were
 * known (Chomps, Solely). Anyone holding a copy saved in that window has the
 * estimates, so their numbers are taken from the seed rather than kept.
 */
const CORRECTED_FOODS = ["jerky", "fruitstrip"];

/**
 * Put back anything the app ships that a saved copy is missing. Saved data
 * reaches the store two ways — rehydrated from this device, or pulled from
 * the cloud on sign-in — and a copy written before a release knows nothing
 * of what that release added. Without this, cloud data silently rolls the
 * Cookbook back to whatever it held when it was last written.
 *
 * A user's own foods, recipes, quantities and edits are never touched; this
 * only adds what is absent, and only re-reads the two ids above.
 */
export function withShippedContent(
  data: Pick<AppData, "foods" | "inventory" | "recipes" | "plan">,
): Pick<AppData, "foods" | "inventory" | "recipes" | "plan"> {
  const foods = [...data.foods];
  const inventory = [...data.inventory];
  let recipes = [...data.recipes];
  let plan = [...(data.plan ?? [])];

  for (const [fid, quantity] of Object.entries(SHIPPED_FOODS)) {
    if (foods.some((f) => f.id === fid)) continue;
    const sf = seedData.foods.find((f) => f.id === fid);
    if (sf) { foods.push(sf); inventory.push({ foodId: sf.id, quantity }); }
  }

  for (const fid of CORRECTED_FOODS) {
    const i = foods.findIndex((f) => f.id === fid);
    const sf = seedData.foods.find((f) => f.id === fid);
    if (i >= 0 && sf) {
      foods[i] = {
        ...foods[i],
        name: sf.name,
        caloriesPerUnit: sf.caloriesPerUnit,
        protein: sf.protein,
        carbs: sf.carbs,
        fat: sf.fat,
      };
    }
  }

  for (const rid of SHIPPED_RECIPES) {
    if (recipes.some((r) => r.id === rid)) continue;
    const sr = seedData.recipes.find((r) => r.id === rid);
    if (sr) recipes.push(sr);
  }

  // Retire the bundled snacks and move any meal planned from one onto the
  // individual item it became, so a day that had a snack still has one.
  recipes = recipes.filter((r) => !(r.id in RETIRED_RECIPES));
  plan = plan.map((m) =>
    m.recipeId in RETIRED_RECIPES
      ? { ...m, recipeId: RETIRED_RECIPES[m.recipeId] }
      : m,
  );

  // Whatever a meal still points at has to exist, or the planner draws a
  // card with nothing behind it.
  const known = new Set(recipes.map((r) => r.id));
  plan = plan.filter((m) => known.has(m.recipeId));

  return { foods, inventory, recipes, plan };
}

// ---- Household helpers ----

/** Everyone the plan feeds: the primary user first, then any added members. */
export interface Eater { id: string; name: string; goals: AppData["goals"] }

export function household(s: Pick<AppData, "goals" | "profile" | "members">): Eater[] {
  return [
    { id: "me", name: "You", goals: s.goals },
    ...(s.members ?? []).map((m) => ({ id: m.id, name: m.name, goals: m.goals })),
  ];
}

/** Summed daily targets for a set of eaters — the household's goal line. */
export function combinedGoals(eaters: Eater[]): AppData["goals"] {
  return eaters.reduce(
    (acc, e) => ({
      dailyCalorieTarget: acc.dailyCalorieTarget + e.goals.dailyCalorieTarget,
      proteinTarget: acc.proteinTarget + e.goals.proteinTarget,
      carbsTarget: acc.carbsTarget + e.goals.carbsTarget,
      fatTarget: acc.fatTarget + e.goals.fatTarget
    }),
    { dailyCalorieTarget: 0, proteinTarget: 0, carbsTarget: 0, fatTarget: 0 },
  );
}

// ---- Cloud sync helpers ----

/** The persisted data slice, without the action functions. */
export function exportData(s: AppState = useApp.getState()): AppData {
  return {
    foods: s.foods,
    inventory: s.inventory,
    recipes: s.recipes,
    plan: s.plan,
    events: s.events ?? [],
    manualGroceries: s.manualGroceries,
    goals: s.goals,
    profile: s.profile,
    focusAreas: s.focusAreas ?? [],
    householdMode: s.householdMode ?? "individual",
    members: s.members ?? [],
    history: s.history,
    stores: s.stores ?? [],
    prices: s.prices ?? [],
    priceQuotes: s.priceQuotes ?? [],
    selectedStoreId: s.selectedStoreId ?? BASE_STORE_ID,
    home: s.home ?? { city: "", state: "", zip: "" }
  };
}

/** Replace local data wholesale (used when pulling from the cloud). */
export function importData(data: Partial<AppData>) {
  // A cloud copy written before a release knows nothing of what that release
  // added, and spreading it over the seed would drop the difference. Put the
  // shipped content back before it reaches the store.
  const shipped = withShippedContent({
    foods: data.foods ?? seedData.foods,
    inventory: data.inventory ?? seedData.inventory,
    recipes: data.recipes ?? seedData.recipes,
    plan: data.plan ?? seedData.plan,
  });
  useApp.setState({
    ...seedData,
    ...data,
    ...shipped,
    events: data.events ?? [],
    focusAreas: data.focusAreas ?? seedData.focusAreas,
    householdMode: data.householdMode ?? "individual",
    members: data.members ?? [],
    goals: { ...seedData.goals, ...(data.goals ?? {}) },
    profile: { ...seedData.profile, ...(data.profile ?? {}) },
    stores: data.stores ?? [],
    prices: data.prices?.length ? data.prices : seedData.prices,
    selectedStoreId: data.selectedStoreId ?? BASE_STORE_ID,
    home: { ...seedData.home, ...(data.home ?? {}) }
  });
}

// ---- Derived selectors (the "everything stays in sync" logic) ----

export function foodById(foods: Food[], id: string) {
  return foods.find((f) => f.id === id);
}

/** Calories contributed by one ingredient line (quantity × per-unit calories). */
export function ingredientCalories(
  ing: { foodId: string; quantity: number },
  foods: Food[],
): number {
  const food = foodById(foods, ing.foodId);
  return food ? Math.round(food.caloriesPerUnit * ing.quantity) : 0;
}

/** Raw (unrounded) macro+calorie totals for the WHOLE recipe (all servings),
 *  expanding any sub-recipe components. `seen` guards against cycles. */
function grossTotals(
  recipe: Recipe,
  foods: Food[],
  recipes: Recipe[],
  seen: Set<string>,
): Totals {
  const acc = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const ing of recipe.ingredients) {
    const food = foodById(foods, ing.foodId);
    if (!food) continue;
    acc.calories += food.caloriesPerUnit * ing.quantity;
    acc.protein += food.protein * ing.quantity;
    acc.carbs += food.carbs * ing.quantity;
    acc.fat += food.fat * ing.quantity;
  }
  for (const comp of recipe.components ?? []) {
    if (seen.has(comp.recipeId) || comp.recipeId === recipe.id) continue;
    const sub = recipes.find((r) => r.id === comp.recipeId);
    if (!sub) continue;
    const per = perServingRaw(sub, foods, recipes, new Set(seen).add(recipe.id));
    acc.calories += per.calories * comp.servings;
    acc.protein += per.protein * comp.servings;
    acc.carbs += per.carbs * comp.servings;
    acc.fat += per.fat * comp.servings;
  }
  return acc;
}

function perServingRaw(recipe: Recipe, foods: Food[], recipes: Recipe[], seen: Set<string>): Totals {
  const g = grossTotals(recipe, foods, recipes, seen);
  const s = recipe.servings || 1;
  return { calories: g.calories / s, protein: g.protein / s, carbs: g.carbs / s, fat: g.fat / s };
}

/** Total calories for the whole recipe (all servings), including sub-recipes. */
export function recipeTotalCalories(recipe: Recipe, foods: Food[], recipes: Recipe[] = []): number {
  return Math.round(grossTotals(recipe, foods, recipes, new Set()).calories);
}

/** Calories for one serving of a recipe, including sub-recipes. */
export function recipeCaloriesPerServing(recipe: Recipe, foods: Food[], recipes: Recipe[] = []): number {
  return Math.round(perServingRaw(recipe, foods, recipes, new Set()).calories);
}

/** Full macro + calorie totals for one serving of a recipe, including sub-recipes. */
export function recipeTotalsPerServing(recipe: Recipe, foods: Food[], recipes: Recipe[] = []): Totals {
  const p = perServingRaw(recipe, foods, recipes, new Set());
  return {
    calories: Math.round(p.calories),
    protein: Math.round(p.protein),
    carbs: Math.round(p.carbs),
    fat: Math.round(p.fat)
  };
}

/** Calories contributed by one sub-recipe component (per-serving × servings). */
export function componentCalories(
  comp: { recipeId: string; servings: number },
  foods: Food[],
  recipes: Recipe[],
): number {
  const sub = recipes.find((r) => r.id === comp.recipeId);
  if (!sub) return 0;
  return Math.round(recipeCaloriesPerServing(sub, foods, recipes) * comp.servings);
}

/** Combined calorie + macro totals for a set of planned meals. */
export function plannedTotals(
  meals: PlannedMeal[],
  recipes: Recipe[],
  foods: Food[],
): Totals {
  const acc = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const meal of meals) {
    const recipe = recipes.find((r) => r.id === meal.recipeId);
    if (!recipe) continue;
    const per = recipeTotalsPerServing(recipe, foods, recipes);
    acc.calories += per.calories * meal.servings;
    acc.protein += per.protein * meal.servings;
    acc.carbs += per.carbs * meal.servings;
    acc.fat += per.fat * meal.servings;
  }
  return acc;
}

/** Total quantity of each food required by a set of planned meals — sub-recipe
 *  components are expanded down to their underlying foods. */
export function neededQuantities(
  meals: PlannedMeal[],
  recipes: Recipe[],
): Record<string, number> {
  const need: Record<string, number> = {};
  const addRecipe = (recipe: Recipe, factor: number, seen: Set<string>) => {
    for (const ing of recipe.ingredients) {
      need[ing.foodId] = (need[ing.foodId] ?? 0) + ing.quantity * factor;
    }
    for (const comp of recipe.components ?? []) {
      if (seen.has(comp.recipeId) || comp.recipeId === recipe.id) continue;
      const sub = recipes.find((r) => r.id === comp.recipeId);
      if (!sub) continue;
      const subFactor = (comp.servings * factor) / (sub.servings || 1);
      addRecipe(sub, subFactor, new Set(seen).add(recipe.id));
    }
  };
  for (const meal of meals) {
    const recipe = recipes.find((r) => r.id === meal.recipeId);
    if (!recipe) continue;
    addRecipe(recipe, meal.servings / (recipe.servings || 1), new Set());
  }
  return need;
}

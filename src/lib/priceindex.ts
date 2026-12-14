// A price index for the shops around you: what the same basket costs at each.
//
// NOTHING HERE IS REAL. Every figure below is invented, and the module says so
// out loud so no part of the app mistakes it for a price someone paid. It
// exists so the screen can be built and argued about before there is a source
// of live prices to plug into it — see `IndexStore` for the shape a real
// source would have to fill.

/** One line of the basket: a staple, and how much of it the basket holds. */
export interface BasketItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
}

/** What one shop charges for the basket. `prices` is keyed by BasketItem id. */
export interface IndexStore {
  id: string;
  name: string;
  /** Miles from home, as the app would compute it from the store's address. */
  distance: number;
  /** Where the pin goes, 0-1 across the map frame rather than real degrees. */
  at: { x: number; y: number };
  prices: Record<string, number>;
}

/**
 * The basket the index is measured against.
 *
 * A price index is only meaningful against a fixed list — "milk is cheaper at
 * Berkeley Bowl" means nothing until you say how much milk. Twelve staples is
 * the usual shape of one of these.
 */
export const SAMPLE_BASKET: BasketItem[] = [
  { id: "milk", name: "Whole milk", quantity: 1, unit: "gal" },
  { id: "eggs", name: "Eggs", quantity: 12, unit: "each" },
  { id: "bread", name: "Sandwich bread", quantity: 1, unit: "loaf" },
  { id: "beef", name: "Ground beef", quantity: 1, unit: "lb" },
  { id: "chicken", name: "Chicken breast", quantity: 2, unit: "lb" },
  { id: "rice", name: "White rice", quantity: 2, unit: "lb" },
  { id: "pasta", name: "Pasta", quantity: 1, unit: "lb" },
  { id: "bananas", name: "Bananas", quantity: 2, unit: "lb" },
  { id: "apples", name: "Apples", quantity: 2, unit: "lb" },
  { id: "onions", name: "Onions", quantity: 2, unit: "lb" },
  { id: "butter", name: "Butter", quantity: 1, unit: "lb" },
  { id: "coffee", name: "Coffee", quantity: 12, unit: "oz" },
];

/** Invented shops at invented prices, for building the screen against. */
export const SAMPLE_STORES: IndexStore[] = [
  {
    id: "bowl", name: "Berkeley Bowl", distance: 0.8, at: { x: 0.34, y: 0.42 },
    prices: { milk: 4.49, eggs: 5.29, bread: 3.99, beef: 6.49, chicken: 11.98,
      rice: 2.79, pasta: 1.89, bananas: 1.38, apples: 3.98, onions: 2.18,
      butter: 4.99, coffee: 8.49 },
  },
  {
    id: "safeway", name: "Safeway College Ave", distance: 1.2, at: { x: 0.62, y: 0.3 },
    prices: { milk: 5.49, eggs: 6.49, bread: 4.79, beef: 7.99, chicken: 13.98,
      rice: 3.49, pasta: 2.29, bananas: 1.58, apples: 4.98, onions: 2.58,
      butter: 6.49, coffee: 10.99 },
  },
  {
    id: "monterey", name: "Monterey Market", distance: 1.9, at: { x: 0.2, y: 0.68 },
    prices: { milk: 4.79, eggs: 5.79, bread: 4.29, beef: 6.99, chicken: 12.98,
      rice: 3.19, pasta: 2.09, bananas: 1.18, apples: 3.48, onions: 1.98,
      butter: 5.49, coffee: 9.49 },
  },
  {
    id: "trader", name: "Trader Joe's", distance: 2.3, at: { x: 0.74, y: 0.62 },
    prices: { milk: 4.29, eggs: 4.99, bread: 3.49, beef: 7.49, chicken: 12.49,
      rice: 2.99, pasta: 1.49, bananas: 1.14, apples: 3.99, onions: 2.49,
      butter: 4.49, coffee: 7.99 },
  },
  {
    id: "grocery", name: "Grocery Outlet", distance: 3.1, at: { x: 0.5, y: 0.82 },
    prices: { milk: 3.99, eggs: 4.49, bread: 2.99, beef: 5.99, chicken: 10.98,
      rice: 2.49, pasta: 1.29, bananas: 1.58, apples: 4.49, onions: 2.99,
      butter: 4.29, coffee: 6.99 },
  },
  {
    id: "whole", name: "Whole Foods", distance: 2.7, at: { x: 0.82, y: 0.2 },
    prices: { milk: 5.99, eggs: 7.49, bread: 5.49, beef: 9.99, chicken: 15.98,
      rice: 4.29, pasta: 2.99, bananas: 1.74, apples: 5.98, onions: 3.18,
      butter: 7.49, coffee: 12.99 },
  },
];

/** What the basket comes to at one shop. */
export function basketTotal(store: IndexStore, basket: BasketItem[]): number {
  return basket.reduce((sum, item) => sum + (store.prices[item.id] ?? 0), 0);
}

export interface RankedStore {
  store: IndexStore;
  total: number;
  /** Dollars more than the cheapest shop; 0 for the cheapest itself. */
  over: number;
  /** How many of the basket's lines this shop is cheapest on. */
  wins: number;
}

/**
 * The shops in order of what the basket costs, cheapest first.
 *
 * `wins` is there because the total is not the whole story: a shop can lose on
 * the basket and still be the place to buy your coffee, and that is the thing
 * a price index is actually useful for.
 */
export function rankStores(stores: IndexStore[], basket: BasketItem[]): RankedStore[] {
  const cheapestFor = (itemId: string) =>
    Math.min(...stores.map((s) => s.prices[itemId] ?? Infinity));

  const totals = stores.map((store) => ({
    store,
    total: basketTotal(store, basket),
    wins: basket.filter(
      (i) => (store.prices[i.id] ?? Infinity) <= cheapestFor(i.id) + 1e-9,
    ).length,
  }));

  const best = Math.min(...totals.map((t) => t.total));
  return totals
    .map((t) => ({ ...t, over: t.total - best }))
    .sort((a, b) => a.total - b.total);
}

"use client";

import { useMemo, useRef, useState } from "react";
import { DollarSign, Store as StoreIcon, Copy, TriangleAlert, Download, Upload } from "lucide-react";
import Link from "next/link";
import { useApp } from "@/lib/store";
import {
  BASE_STORE_ID,
  BEST_STORE_ID,
  bestPriceFor,
  priceFor,
  fmtMoney,
  recipeTotalCost,
  recipeCostPerServing,
  inventoryValue,
  isComplete,
  type CostTotals
} from "@/lib/cost";
import { SettingsButton } from "@/components/SettingsButton";
import { KitchenMenu } from "@/components/KitchenMenu";
import { FoodShelves } from "@/components/FoodShelves";
import { SectionTabs, KITCHEN_TABS } from "@/components/SectionTabs";
import { pricePerBuyUnit } from "@/lib/units";
import { gramsForFood } from "@/lib/usda";
import { pricesToCsv, csvToPrices } from "@/lib/pricesio";
import { download, exportName } from "@/lib/exportfile";

/** A money figure that says out loud when it is missing prices. */
function Money({ t, className = "" }: { t: CostTotals; className?: string }) {
  const short = t.lines - t.priced;
  return (
    <span className={className}>
      {fmtMoney(t.cost)}
      {short > 0 && (
        <span
          className="ml-1 text-[11px] font-normal text-warn-soft"
          title={`${short} of ${t.lines} ingredient lines have no price yet, so this total is low.`}
        >
          +{short} unpriced
        </span>
      )}
    </span>
  );
}

export default function Costs() {
  const {
    foods, recipes, inventory, prices, stores, selectedStoreId,
    selectStore, seedStorePricesFromBase, setPrice
  } = useApp();

  const [copied, setCopied] = useState<number | null>(null);
  const priceFileRef = useRef<HTMLInputElement | null>(null);
  const [priceImportMsg, setPriceImportMsg] = useState<string | null>(null);

  const storeName =
    selectedStoreId === BEST_STORE_ID
      ? "Best price"
      : selectedStoreId === BASE_STORE_ID
        ? "Base prices"
        : (stores.find((s) => s.id === selectedStoreId)?.name ?? "Base prices");

  // "Best price" isn't a real shop — there's nothing to file a price sheet
  // against until a real store (or the base-price row) is selected.
  const canPriceCsv = selectedStoreId !== BEST_STORE_ID;

  const exportPricesCsv = () => {
    const csv = pricesToCsv(
      foods,
      (foodId) => prices.find((p) => p.storeId === selectedStoreId && p.foodId === foodId)?.pricePerUnit ?? null,
    );
    download(exportName(`prices-${storeName}`, new Date(), "csv"), "text/csv", csv);
  };

  const onImportPricesFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const { items, errors } = csvToPrices(String(reader.result ?? ""), foods);
      for (const it of items) setPrice(selectedStoreId, it.food.id, it.pricePerUnit);
      setPriceImportMsg(
        `${items.length} price${items.length === 1 ? "" : "s"} updated at ${storeName}` +
          (errors.length ? ` · ${errors.length} row${errors.length === 1 ? "" : "s"} skipped` : ""),
      );
      setTimeout(() => setPriceImportMsg(null), 6000);
    };
    reader.readAsText(file);
  };

  const kitchenValue = inventoryValue(inventory, prices, selectedStoreId);

  const coverage = useMemo(() => {
    const priced = foods.filter((f) => priceFor(prices, selectedStoreId, f.id) !== null).length;
    return { priced, total: foods.length };
  }, [foods, prices, selectedStoreId]);

  /**
   * Every ingredient priced somewhere real, across every shop. Foods only the
   * base row knows about are left out: a single column of typical figures is
   * not a comparison, and it would bury the rows that are.
   */
  const comparison = useMemo(() => {
    const columns = [BASE_STORE_ID, ...stores.map((s) => s.id)];
    return foods
      .map((food) => {
        // Each row reads in the unit that food is bought by, so a price here
        // matches the one on its receipt rather than the one recipes divide by.
        const grams = food.buyUnit ? (gramsForFood(food)?.grams ?? null) : null;
        const cells = columns.map((storeId) => {
          const raw = prices.find((p) => p.storeId === storeId && p.foodId === food.id)?.pricePerUnit ?? null;
          return { storeId, price: raw == null ? null : pricePerBuyUnit(raw, food, grams).amount };
        });
        const label = pricePerBuyUnit(0, food, grams).label;
        return { food, label, cells, best: bestPriceFor(prices, food.id)?.storeId };
      })
      .filter((r) => r.cells.some((c) => c.storeId !== BASE_STORE_ID && c.price != null))
      .sort((a, b) => a.food.name.localeCompare(b.food.name));
  }, [foods, prices, stores]);

  const recipeRows = useMemo(
    () =>
      recipes
        .map((r) => ({
          recipe: r,
          total: recipeTotalCost(r, recipes, prices, selectedStoreId),
          per: recipeCostPerServing(r, recipes, prices, selectedStoreId)
        }))
        .sort((a, b) => b.per.cost - a.per.cost),
    [recipes, prices, selectedStoreId],
  );

  const onCopyBase = () => {
    const n = seedStorePricesFromBase(selectedStoreId);
    setCopied(n);
    setTimeout(() => setCopied(null), 4000);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Cost repository</h1>
          <p className="mt-1 text-sm text-muted">
            Every ingredient priced per its own unit — recipes, the plan and your grocery list cost themselves from here.
          </p>
        </div>
        <div className="flex min-w-0 items-start gap-2 md:shrink-0">
          <label className="flex h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm md:h-11">
            <StoreIcon size={16} className="text-muted" />
            <select
              value={selectedStoreId}
              onChange={(e) => selectStore(e.target.value)}
              aria-label="Which store's prices to cost against"
              className="min-w-0 max-w-[46vw] truncate bg-transparent text-sm text-ink-2 outline-none md:max-w-none"
            >
              <option value={BEST_STORE_ID}>Best price — cheapest of your stores</option>
              <option value={BASE_STORE_ID}>Base prices (any store)</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                  {s.city ? ` — ${s.city}` : ""}
                </option>
              ))}
            </select>
          </label>
          {canPriceCsv && (
            <>
              {/*
                One labelled control rather than two loose icons. The import
                half used to be a bare upload arrow with only a tooltip on it:
                nothing to read on a phone, where there is no hover, and
                nothing at all for a screen reader.
              */}
              <span className="flex h-10 shrink-0 items-center overflow-hidden rounded-xl border border-line bg-surface md:h-11">
                <span className="hidden pl-3 pr-1 text-xs font-medium text-muted sm:inline">
                  Prices CSV
                </span>
                <button
                  onClick={exportPricesCsv}
                  aria-label={`Export ${storeName} prices as CSV`}
                  title={`Export ${storeName} prices as CSV`}
                  className="flex h-full items-center gap-1.5 px-3 text-sm text-ink-2 transition-colors hover:bg-surface-3"
                >
                  <Download size={15} />
                  <span className="text-xs sm:hidden">Export</span>
                </button>
                <span aria-hidden className="h-5 w-px bg-line" />
                <button
                  onClick={() => priceFileRef.current?.click()}
                  aria-label={`Import prices for ${storeName} from CSV`}
                  title={`Import prices for ${storeName} from CSV`}
                  className="flex h-full items-center gap-1.5 px-3 text-sm text-ink-2 transition-colors hover:bg-surface-3"
                >
                  <Upload size={15} />
                  <span className="text-xs sm:hidden">Import</span>
                </button>
              </span>
              <input
                ref={priceFileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => { onImportPricesFile(e.target.files?.[0]); e.target.value = ""; }}
              />
            </>
          )}
          <KitchenMenu context="kitchen" />
          <SettingsButton className="hidden md:flex" />
        </div>
      </header>

      <SectionTabs tabs={KITCHEN_TABS} />

      {priceImportMsg && (
        <p className="mb-4 rounded-xl border border-accent/30 bg-accent-wash px-3 py-2 text-sm text-accent-soft">
          {priceImportMsg}
        </p>
      )}

      {/* Roll-ups: the same numbers the other tabs will show. */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Kitchen on hand" value={<Money t={kitchenValue} />} hint="Value of current stock" />
        <Stat
          label="Priced foods"
          value={
            <span className={coverage.priced === coverage.total ? "text-accent-soft" : ""}>
              {coverage.priced}
              <span className="text-muted">/{coverage.total}</span>
            </span>
          }
          hint={`At ${storeName}`}
        />
      </div>

      {selectedStoreId !== BASE_STORE_ID && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl card px-4 py-3 text-sm">
          <p className="text-muted">
            Blank prices at <span className="text-ink">{storeName}</span> fall back to your base
            price. Fill one in to override it for this store only.
          </p>
          <button
            onClick={onCopyBase}
            className="flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium field hover:brightness-125"
          >
            <Copy size={14} />
            {copied == null ? "Copy base prices here" : copied === 0 ? "Nothing to copy" : `Copied ${copied}`}
          </button>
        </div>
      )}

      {/* --- The repository itself: the same shelves the other two tabs use --- */}
      <FoodShelves mode="price" foods={foods} />

      {/* --- Every ingredient, at every shop --- */}
      <section className="mt-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Price by store
          </h2>
          <span className="text-[11px] text-muted">
            cheapest is what &ldquo;Best price&rdquo; costs against
          </span>
        </div>
        <div className="overflow-x-auto rounded-2xl card">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-[11px] font-medium uppercase tracking-wide text-muted">
                <th className="px-4 py-2 text-left font-medium">Ingredient</th>
                <th className="px-3 py-2 text-right font-medium">Base</th>
                {stores.map((st) => (
                  <th key={st.id} className="px-3 py-2 text-right font-medium">
                    <span className="block max-w-24 truncate">{st.name}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.map(({ food, label, cells, best }) => (
                <tr key={food.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">
                    <span className="block truncate">{food.name}</span>
                    <span className="text-[10px] text-muted">per {label}</span>
                  </td>
                  {cells.map((c) => (
                    <td
                      key={c.storeId}
                      className={`px-3 py-2 text-right tabular-nums ${
                        c.price == null
                          ? "text-faint"
                          : c.storeId === best
                            ? "font-semibold text-accent-soft"
                            : "text-ink-2"
                      }`}
                    >
                      {c.price == null ? "—" : fmtMoney(c.price)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {comparison.length === 0 && (
          <p className="mt-2 text-[11px] text-muted">
            No ingredient is priced at more than one place yet — import a receipt at a
            second store and the comparison fills in.
          </p>
        )}
        {stores.length === 0 && (
          <p className="mt-2 text-[11px] text-muted">
            Only base prices so far. Add a store on the Stores tab, or file a receipt
            against one, and its column appears here.
          </p>
        )}
      </section>

      {/* --- What that costs, per recipe --- */}
      <section className="mt-8">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Recipe cost
          </h2>
          <span className="text-[11px] text-muted">at {storeName}</span>
        </div>
        <div className="overflow-hidden rounded-2xl card">
          <div className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted">
            <span className="flex-1">Recipe</span>
            <span className="w-28 text-right">Per serving</span>
            <span className="w-32 text-right">Whole recipe</span>
          </div>
          {recipeRows.map(({ recipe, total, per }) => (
            <div key={recipe.id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 text-sm last:border-0">
              <span className="min-w-0 flex-1 truncate">
                {recipe.name}
                <span className="ml-2 text-[11px] text-muted">{recipe.servings} servings</span>
              </span>
              <span className="w-28 text-right tabular-nums">
                {isComplete(per) || per.priced > 0 ? fmtMoney(per.cost) : <span className="text-faint">—</span>}
              </span>
              <span className="w-32 text-right tabular-nums">
                <Money t={total} />
              </span>
            </div>
          ))}
        </div>
        {recipeRows.some((r) => !isComplete(r.total)) && (
          <p className="mt-2 flex items-start gap-2 text-[11px] text-warn-soft">
            <TriangleAlert size={13} className="mt-px shrink-0" />
            Recipes marked &ldquo;unpriced&rdquo; are missing a price on at least one ingredient, so
            their totals are lower than the real cost. Fill those in above.
          </p>
        )}
      </section>

      <p className="mt-6 text-center text-xs text-muted">
        Shopping somewhere else?{" "}
        <Link href="/stores" className="text-accent-soft hover:underline">
          Pick a store
        </Link>{" "}
        and every figure here re-costs against it.
      </p>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint: string }) {
  return (
    <div className="rounded-2xl card px-4 py-3">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
        <DollarSign size={12} /> {label}
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{hint}</div>
    </div>
  );
}

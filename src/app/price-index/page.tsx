"use client";

import { useMemo, useState } from "react";
import { TriangleAlert, Trophy, ChevronDown } from "lucide-react";
import { fmtMoney } from "@/lib/cost";
import {
  SAMPLE_BASKET, SAMPLE_STORES, rankStores, type RankedStore,
} from "@/lib/priceindex";
import { SettingsButton } from "@/components/SettingsButton";
import { SectionTabs, SHOPPING_TABS } from "@/components/SectionTabs";
import { PriceMap } from "@/components/PriceMap";

/**
 * What the same basket costs at each shop near you.
 *
 * A frame, not a feature: the prices below are invented, because there is no
 * source of live shelf prices wired up yet. What it is for is settling the
 * shape of the screen — a map of who is where, a ranking of what the basket
 * comes to, and the per-item detail underneath — so that when real prices do
 * arrive there is somewhere for them to go.
 */
export default function PriceIndex() {
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const ranked = useMemo(() => rankStores(SAMPLE_STORES, SAMPLE_BASKET), []);
  const cheapest = ranked[0];

  // The cheapest price anyone charges for each line, so a row can say whether
  // this shop is the one to buy that thing at.
  const best = useMemo(() => {
    const m: Record<string, number> = {};
    for (const item of SAMPLE_BASKET) {
      m[item.id] = Math.min(...SAMPLE_STORES.map((s) => s.prices[item.id] ?? Infinity));
    }
    return m;
  }, []);

  const pick = (id: string) => {
    setSelected(id);
    setOpen((o) => (o === id ? o : id));
  };

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Price index</h1>
          <p className="mt-1 text-sm text-muted">
            What the same basket of {SAMPLE_BASKET.length} staples costs at each shop near you.
          </p>
        </div>
        <SettingsButton className="hidden md:flex" />
      </header>

      <SectionTabs tabs={SHOPPING_TABS} />

      {/* Said plainly and up front, because a screen full of confident dollar
          figures is exactly the kind of thing that gets believed. */}
      <p className="mb-4 flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2.5 text-[11px] leading-4 text-warn-soft">
        <TriangleAlert size={13} className="mt-px shrink-0" />
        <span>
          <span className="font-semibold">Sample data.</span> Every price and position on this
          page is invented. It is here to settle how the screen works before there is a
          source of live shelf prices to put in it — none of it is a price anyone charged.
        </span>
      </p>

      <PriceMap ranked={ranked} selected={selected} onSelect={pick} />

      <section className="mt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Cheapest first
          </h2>
          <span className="text-[11px] text-muted">
            {SAMPLE_BASKET.length} staples · {ranked.length} shops
          </span>
        </div>

        <div className="space-y-2">
          {ranked.map((row) => (
            <StoreRow
              key={row.store.id}
              row={row}
              cheapestTotal={cheapest.total}
              best={best}
              selected={selected === row.store.id}
              open={open === row.store.id}
              onToggle={() => {
                setSelected(row.store.id);
                setOpen((o) => (o === row.store.id ? null : row.store.id));
              }}
            />
          ))}
        </div>

        <p className="mt-4 text-center text-[11px] text-muted">
          Cheapest basket is {fmtMoney(cheapest.total)} at {cheapest.store.name}; the dearest
          is {fmtMoney(ranked[ranked.length - 1].total)}, a difference of{" "}
          {fmtMoney(ranked[ranked.length - 1].total - cheapest.total)} on one shop.
        </p>
      </section>
    </div>
  );
}

/** One shop: the headline, and the basket line by line when opened. */
function StoreRow({
  row, cheapestTotal, best, selected, open, onToggle,
}: {
  row: RankedStore;
  cheapestTotal: number;
  best: Record<string, number>;
  selected: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { store, total, over, wins } = row;
  const isBest = over === 0;
  // How far along the bar this shop sits, cheapest at the left.
  const spread = Math.max(total / cheapestTotal - 1, 0);

  return (
    <div
      className={`overflow-hidden rounded-2xl border transition-colors ${
        selected ? "border-accent" : "border-line"
      }`}
    >
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-3"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            {isBest && <Trophy size={14} className="shrink-0 text-accent-soft" />}
            <span className="truncate text-sm font-semibold text-ink">{store.name}</span>
          </span>
          <span className="mt-0.5 block text-[11px] text-muted">
            {store.distance} mi · cheapest on {wins} of {Object.keys(best).length}
          </span>
          {/* The bar is the comparison the number alone doesn't give you. */}
          <span className="mt-1.5 block h-1 w-full max-w-56 overflow-hidden rounded-full bg-track">
            <span
              className={`block h-full rounded-full ${isBest ? "bg-accent" : "bg-warn"}`}
              style={{ width: Math.max(6, 100 - spread * 320) + "%" }}
            />
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-base font-semibold tabular-nums text-ink">
            {fmtMoney(total)}
          </span>
          <span
            className={`block text-[11px] tabular-nums ${
              isBest ? "text-accent-soft" : "text-warn-soft"
            }`}
          >
            {isBest ? "cheapest" : "+" + fmtMoney(over)}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ul className="divide-y divide-line border-t border-line">
          {SAMPLE_BASKET.map((item) => {
            const price = store.prices[item.id];
            const cheapestHere = price != null && price <= best[item.id] + 1e-9;
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-2 text-sm"
              >
                <span className="min-w-0 truncate text-ink-2">
                  {item.name}
                  <span className="ml-1.5 text-[11px] text-muted">
                    {item.quantity} {item.unit}
                  </span>
                </span>
                <span
                  className={`shrink-0 tabular-nums ${
                    cheapestHere ? "font-semibold text-accent-soft" : "text-muted"
                  }`}
                >
                  {price == null ? "—" : fmtMoney(price)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

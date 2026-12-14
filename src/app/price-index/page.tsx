"use client";

import { useMemo, useState } from "react";
import { addWeeks, format } from "date-fns";
import { TriangleAlert, Trophy, ChevronDown, Store as StoreIcon } from "lucide-react";
import { fmtMoney } from "@/lib/cost";
import { quantityCost } from "@/lib/cost";
import { useApp } from "@/lib/store";
import { weekDays, isoOf } from "@/lib/week";
import {
  SAMPLE_BASKET, SAMPLE_STORES, rankStores,
  pricePlanAcrossStores, needLines,
  type RankedStore, type PlanPrice,
} from "@/lib/priceindex";
import { SettingsButton } from "@/components/SettingsButton";
import { SectionTabs, SHOPPING_TABS } from "@/components/SectionTabs";
import { WeekBar } from "@/components/WeekBar";
import { useWeekView } from "@/lib/weekview";
import { PriceMap } from "@/components/PriceMap";

type View = "today" | "week" | "staples";

const VIEWS: { key: View; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "staples", label: "Staple basket" },
];

/**
 * What your food would cost at each shop near you.
 *
 * Two different questions share this screen, which is what the view switch
 * picks between. Today and This week price the meals you have actually
 * planned, at the shops you actually use, from the prices you have recorded —
 * every figure real. The staple basket is a fixed twelve-item list at invented
 * shops, which is the shape a live area-wide index would take once there is a
 * source of shelf prices to fill it; it says so where it is shown.
 */
export default function PriceIndex() {
  const { plan, recipes, foods, stores, prices } = useApp();
  const [view, setView] = useState<View>("week");
  // The same week the Grocery list is on, so the two tabs never disagree
  // about which basket is being talked about.
  const weekOffset = useWeekView((s) => s.weekOffset);
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const week = useMemo(() => weekDays(addWeeks(new Date(), weekOffset)), [weekOffset]);
  // Today means today, whatever week is being browsed; stepping the week
  // forward and asking for "today" would otherwise mean nothing.
  const days = useMemo(
    () => (view === "today" ? [isoOf(new Date())] : week.map(isoOf)),
    [view, week],
  );

  const meals = useMemo(
    () => (view === "staples" ? [] : plan.filter((m) => days.includes(m.date))),
    [plan, days, view],
  );

  const real = useMemo(
    () => pricePlanAcrossStores(meals, recipes, stores, prices),
    [meals, recipes, stores, prices],
  );

  const sample = useMemo(() => rankStores(SAMPLE_STORES, SAMPLE_BASKET), []);
  const isSample = view === "staples";

  // The map takes the same shape either way, so it never learns which it is.
  const pins = isSample
    ? sample
    : real.rows.map((r) => ({
        store: { id: r.store.id, name: r.store.name, distance: 0, at: r.at, prices: {} },
        total: r.total, over: r.over, wins: r.priced,
      }));

  const lines = useMemo(() => needLines(real.need, foods), [real.need, foods]);

  const pick = (id: string) => { setSelected(id); setOpen(id); };

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Price index</h1>
          <p className="mt-1 text-sm text-muted">
            What your food would cost at each shop near you.
          </p>
        </div>
        <SettingsButton className="hidden md:flex" />
      </header>

      <SectionTabs tabs={SHOPPING_TABS} />

      {/* Which basket is being priced */}
      <div className="mb-4 flex w-fit rounded-xl border border-line bg-surface p-0.5 text-sm">
        {VIEWS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => { setView(key); setSelected(null); setOpen(null); }}
            aria-pressed={view === key}
            className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
              view === key
                ? "bg-gradient-to-b from-accent to-accent-deep text-on-accent shadow"
                : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "week" && (
        <WeekBar
          right={
            <span className="text-muted">
              {meals.length} {meals.length === 1 ? "meal" : "meals"}
            </span>
          }
        />
      )}

      {view === "today" && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl card px-4 py-2.5 text-sm">
          <span className="text-muted">
            <span className="font-medium text-ink">{format(new Date(), "EEEE")}</span>
            {", " + format(new Date(), "MMMM d, yyyy")}
          </span>
          <span className="text-muted">
            {meals.length} {meals.length === 1 ? "meal" : "meals"}
          </span>
        </div>
      )}

      {isSample ? (
        <p className="mb-4 flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2.5 text-[11px] leading-4 text-warn-soft">
          <TriangleAlert size={13} className="mt-px shrink-0" />
          <span>
            <span className="font-semibold">Sample data.</span> These twelve staples at these
            six shops are invented — the shape a live area-wide index would take, before
            there is a source of shelf prices to fill it. Today and This week price your own
            meals from your own recorded prices.
          </span>
        </p>
      ) : (
        <p className="mb-4 text-[11px] leading-4 text-muted">
          {meals.length === 0 ? (
            <>Nothing planned here yet — add meals on the Meal Plan and they get priced.</>
          ) : (
            <>
              {lines.length} {lines.length === 1 ? "food" : "foods"} to buy, priced from what
              you have recorded at each shop.
            </>
          )}
        </p>
      )}

      <PriceMap
        ranked={pins}
        selected={selected}
        onSelect={pick}
        bestId={
          isSample
            ? sample[0]?.store.id
            : (real.rows.find((r) => r.complete && r.over === 0)?.store.id ?? null)
        }
      />

      <section className="mt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
            Cheapest first
          </h2>
          <span className="text-[11px] text-muted">
            {isSample
              ? `${SAMPLE_BASKET.length} staples · ${sample.length} shops`
              : `${lines.length} foods · ${stores.length} shops`}
          </span>
        </div>

        {isSample ? (
          <SampleList ranked={sample} />
        ) : stores.length === 0 ? (
          <Empty text="No shops saved yet — add one on the Stores tab and its prices show up here." />
        ) : lines.length === 0 ? (
          <Empty
            text={
              view === "today"
                ? "Nothing planned today, so there is nothing to price. Add meals on the Meal Plan."
                : "Nothing planned this week, so there is nothing to price. Add meals on the Meal Plan."
            }
          />
        ) : (
          <div className="space-y-2">
            {real.rows.map((row) => (
              <PlanRow
                key={row.store.id}
                row={row}
                lines={lines}
                prices={prices}
                selected={selected === row.store.id}
                open={open === row.store.id}
                onToggle={() => {
                  setSelected(row.store.id);
                  setOpen((o) => (o === row.store.id ? null : row.store.id));
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-line-2 px-4 py-10 text-center text-sm text-muted">
      {text}
    </p>
  );
}

/** One of your shops, costing the meals you planned. */
function PlanRow({
  row, lines, prices, selected, open, onToggle,
}: {
  row: PlanPrice;
  lines: { foodId: string; name: string; quantity: number; unit: string }[];
  prices: import("@/lib/types").Price[];
  selected: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const { store, total, over, priced, lines: count, complete } = row;
  const isBest = complete && over === 0;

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
            {isBest ? (
              <Trophy size={14} className="shrink-0 text-accent-soft" />
            ) : (
              <StoreIcon size={14} className="shrink-0 text-muted" />
            )}
            <span className="truncate text-sm font-semibold text-ink">{store.name}</span>
          </span>
          <span className="mt-0.5 block text-[11px]">
            {complete ? (
              <span className="text-muted">prices all {count} foods</span>
            ) : (
              <span className="text-warn-soft">
                prices {priced} of {count} — the rest has no price here
              </span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-base font-semibold tabular-nums text-ink">
            {fmtMoney(total)}
          </span>
          <span
            className={`block text-[11px] tabular-nums ${
              isBest ? "text-accent-soft" : complete ? "text-warn-soft" : "text-muted"
            }`}
          >
            {isBest ? "cheapest" : complete ? "+" + fmtMoney(over) : "part of the basket"}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <ul className="divide-y divide-line border-t border-line">
          {lines.map((l) => {
            const c = quantityCost(l.foodId, l.quantity, prices, store.id);
            return (
              <li
                key={l.foodId}
                className="flex items-center justify-between gap-3 px-4 py-2 text-sm"
              >
                <span className="min-w-0 truncate text-ink-2">
                  {l.name}
                  <span className="ml-1.5 text-[11px] text-muted">
                    {Math.round(l.quantity * 100) / 100} {l.unit}
                  </span>
                </span>
                <span
                  className={`shrink-0 tabular-nums ${c == null ? "text-warn-soft" : "text-muted"}`}
                >
                  {c == null ? "no price" : fmtMoney(c)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The invented area-wide index, kept clearly apart from the real figures. */
function SampleList({ ranked }: { ranked: RankedStore[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const cheapest = ranked[0];
  const best: Record<string, number> = {};
  for (const item of SAMPLE_BASKET) {
    best[item.id] = Math.min(...SAMPLE_STORES.map((s) => s.prices[item.id] ?? Infinity));
  }

  return (
    <div className="space-y-2">
      {ranked.map(({ store, total, over, wins }) => {
        const isBest = over === 0;
        const isOpen = open === store.id;
        return (
          <div
            key={store.id}
            className="overflow-hidden rounded-2xl border border-line"
          >
            <button
              onClick={() => setOpen(isOpen ? null : store.id)}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-3 bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-3"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  {isBest && <Trophy size={14} className="shrink-0 text-accent-soft" />}
                  <span className="truncate text-sm font-semibold text-ink">{store.name}</span>
                </span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  {store.distance} mi · cheapest on {wins} of {SAMPLE_BASKET.length}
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
                className={`shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`}
              />
            </button>
            {isOpen && (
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
      })}
      <p className="pt-2 text-center text-[11px] text-muted">
        Cheapest basket is {fmtMoney(cheapest.total)} at {cheapest.store.name}; the dearest is{" "}
        {fmtMoney(ranked[ranked.length - 1].total)}, a difference of{" "}
        {fmtMoney(ranked[ranked.length - 1].total - cheapest.total)} on one shop.
      </p>
    </div>
  );
}

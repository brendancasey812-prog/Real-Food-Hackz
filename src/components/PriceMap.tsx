"use client";

import { Plus, Minus, LocateFixed } from "lucide-react";
import type { RankedStore } from "@/lib/priceindex";

/**
 * A Google-Maps-looking map of the shops, drawn rather than fetched.
 *
 * There is no tile layer here on purpose. A real map wants a tile server and,
 * for Google's own, a billed API key, and this screen has no real prices in it
 * yet — a placeholder feature gets a placeholder map rather than a key and a
 * bill. The palette is Google's: #f8f9fa land, #aadaff water, #c6e8b3 parks,
 * white roads under a soft grey casing, which is what makes it read as that
 * map at a glance.
 *
 * Swapping in the real thing later means replacing the <svg> with a tile layer
 * and turning `store.at` from a 0-1 position into a latitude and longitude.
 * Nothing else on the page reads those numbers.
 */
export function PriceMap({
  ranked, selected, onSelect, bestId,
}: {
  ranked: RankedStore[];
  selected: string | null;
  onSelect: (id: string) => void;
  /**
   * Which shop is actually cheapest, named rather than worked out from the
   * figures. A shop that could only price half the basket also has nothing
   * over the cheapest, and the map would mark every one of them the winner.
   */
  bestId?: string | null;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line">
      {/*
        The viewBox is wide because the frame is: `slice` fills the box and
        crops the overflow, so a 5:3 drawing in a 4:1 slot gets scaled up two
        and a half times and the labels come out the size of headlines. Drawn
        at roughly the width it is shown at, the detail lands at its intended
        size and the crop only ever trims the edges.
      */}
      <svg
        viewBox="0 0 960 260"
        preserveAspectRatio="xMidYMid slice"
        className="block h-64 w-full md:h-80"
        role="img"
        aria-label="Illustrative map of nearby grocery stores"
      >
        {/* Land */}
        <rect width="960" height="260" fill="#f8f9fa" />

        {/* Water — a bay down the left, the way this town actually sits */}
        <path
          d="M0 0 L120 0 C104 70 150 130 96 196 C74 222 58 240 50 260 L0 260 Z"
          fill="#aadaff"
        />

        {/* Parks */}
        <ellipse cx="742" cy="206" rx="118" ry="52" fill="#c6e8b3" />
        <ellipse cx="300" cy="40" rx="76" ry="30" fill="#c6e8b3" />
        <rect x="452" y="104" width="78" height="44" rx="8" fill="#c6e8b3" />
        <ellipse cx="880" cy="56" rx="60" ry="26" fill="#c6e8b3" />

        {/* Roads. Each is drawn twice — a grey casing under a lighter fill —
            which is the trick that makes a flat line read as a road. */}
        <g fill="none" strokeLinecap="round">
          <g stroke="#dadce0">
            <path d="M130 42 H960" strokeWidth="13" />
            <path d="M100 130 H960" strokeWidth="16" />
            <path d="M70 214 H960" strokeWidth="13" />
            <path d="M232 0 V260" strokeWidth="13" />
            <path d="M488 0 V260" strokeWidth="16" />
            <path d="M742 0 V260" strokeWidth="13" />
            <path d="M120 260 L560 70 L960 30" strokeWidth="11" />
          </g>
          <g stroke="#ffffff">
            <path d="M130 42 H960" strokeWidth="8" />
            <path d="M70 214 H960" strokeWidth="8" />
            <path d="M232 0 V260" strokeWidth="8" />
            <path d="M742 0 V260" strokeWidth="8" />
            <path d="M120 260 L560 70 L960 30" strokeWidth="6" />
          </g>
          {/* Arterials: Google tints the bigger roads a pale yellow. */}
          <g stroke="#fdf6d8">
            <path d="M100 130 H960" strokeWidth="11" />
            <path d="M488 0 V260" strokeWidth="11" />
          </g>

          {/* Residential streets, thinner and unlabelled */}
          <g stroke="#ffffff" strokeWidth="3.5">
            <path d="M232 86 H742" />
            <path d="M232 172 H742" />
            <path d="M360 42 V214" />
            <path d="M616 42 V214" />
            <path d="M742 90 H960" />
            <path d="M742 168 H960" />
            <path d="M860 42 V214" />
            <path d="M130 86 H232" />
            <path d="M160 172 H232" />
          </g>
        </g>

        {/* Street labels, the small grey kind */}
        <g fill="#8a8f98" fontSize="9" fontFamily="system-ui, sans-serif">
          <text x="560" y="127">Shattuck Ave</text>
          <text x="492" y="236" transform="rotate(-90 492 236)">College Ave</text>
          <text x="142" y="39">University Ave</text>
          <text x="770" y="211">Telegraph Ave</text>
        </g>
      </svg>

      {/* Pins sit over the drawing, positioned as a share of the frame, so
          they travel with it rather than with anything inside it. */}
      {ranked.map(({ store, total, over }) => {
        const isBest = bestId === undefined ? over === 0 : store.id === bestId;
        const on = selected === store.id;
        const pin = isBest
          ? "bg-accent text-on-accent ring-accent-deep"
          : "bg-page text-ink ring-line";
        return (
          <button
            key={store.id}
            onClick={() => onSelect(store.id)}
            aria-label={store.name + ", $" + total.toFixed(2) + " for the basket"}
            aria-pressed={on}
            style={{ left: (store.at.x * 100) + "%", top: (store.at.y * 100) + "%" }}
            className="absolute -translate-x-1/2 -translate-y-full"
          >
            <span
              className={
                "flex items-center rounded-full px-2 py-1 text-[11px] font-semibold shadow-md ring-1 transition-transform " +
                (on ? "scale-110 " : "") + pin
              }
            >
              ${total.toFixed(0)}
            </span>
            {/* The little tail that turns a label into a pin */}
            <span
              className={
                "mx-auto block h-2 w-0.5 " + (isBest ? "bg-accent-deep" : "bg-line-2")
              }
            />
          </button>
        );
      })}

      {/* Chrome. Inert — a map without it does not look like a map, and it
          will have something to do once a real one is wired up. */}
      <div className="pointer-events-none absolute bottom-3 right-3 flex flex-col gap-2">
        <span className="flex flex-col overflow-hidden rounded-lg bg-page shadow-md ring-1 ring-line">
          <span className="flex h-7 w-7 items-center justify-center text-muted">
            <Plus size={14} />
          </span>
          <span className="h-px w-full bg-line" />
          <span className="flex h-7 w-7 items-center justify-center text-muted">
            <Minus size={14} />
          </span>
        </span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-page text-muted shadow-md ring-1 ring-line">
          <LocateFixed size={14} />
        </span>
      </div>

      <span className="absolute bottom-1 left-2 text-[9px] text-muted">
        Illustrative map — not a survey
      </span>
    </div>
  );
}

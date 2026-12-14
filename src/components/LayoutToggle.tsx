"use client";

import { LayoutGrid, Rows3 } from "lucide-react";
import { useApp } from "@/lib/store";

/**
 * Grid or list, for the tabs that aren't the food shelves.
 *
 * The shelves bundle this with "per row", which only the grid has; everywhere
 * else the choice stands alone. It writes the one setting either way, so
 * switching the Cookbook to a list switches the Food Tracker too — a
 * preference about how you like to read, not about which page you are on.
 */
export function LayoutToggle() {
  const { layout, setLayout } = useApp();
  const current = layout ?? "grid";

  const shape = (key: "grid" | "inline", Icon: typeof LayoutGrid, label: string) => (
    <button
      onClick={() => setLayout(key)}
      aria-pressed={current === key}
      title={label}
      aria-label={label}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
        current === key ? "bg-accent text-on-accent" : "text-muted hover:text-ink"
      }`}
    >
      <Icon size={14} />
      <span className="hidden sm:inline">{key === "grid" ? "Grid" : "List"}</span>
    </button>
  );

  return (
    <span className="flex shrink-0 items-center rounded-xl border border-line bg-surface p-0.5">
      {shape("grid", LayoutGrid, "Show as a grid of cards")}
      {shape("inline", Rows3, "Show as a list of lines")}
    </span>
  );
}

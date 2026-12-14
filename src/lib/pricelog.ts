// Reading the price log: what a thing used to cost, and which way it is going.
//
// The log is append-only and in the order things happened, so everything here
// is a read over that one list. Nothing in this file writes.

import type { PriceLogEntry } from "./types";

/** Every recorded change for one food at one shop, oldest first. */
export function historyFor(
  log: PriceLogEntry[],
  foodId: string,
  storeId: string,
): PriceLogEntry[] {
  return log.filter((e) => e.foodId === foodId && e.storeId === storeId);
}

export interface PriceMove {
  /** What it costs now. */
  now: number;
  /** What it cost before the latest change, when there was a before. */
  was: number | null;
  /** Dollars of change; positive means dearer. Null on a first price. */
  change: number | null;
  /** Share of the old price, so 0.1 is ten percent dearer. */
  share: number | null;
  /** When the current price was recorded. */
  at: string;
  /** The oldest recorded price, for "since you started tracking it". */
  first: number | null;
  /** How many changes are on record. */
  count: number;
}

/**
 * What the latest change to a price did.
 *
 * `was` is the price before the most recent one rather than any particular
 * date: the log records changes, not days, so "last week's price" is a
 * question it cannot answer and this does not pretend to.
 */
export function latestMove(
  log: PriceLogEntry[],
  foodId: string,
  storeId: string,
): PriceMove | null {
  const h = historyFor(log, foodId, storeId);
  if (h.length === 0) return null;

  const now = h[h.length - 1];
  const was = h.length > 1 ? h[h.length - 2].pricePerUnit : null;
  const change = was == null ? null : now.pricePerUnit - was;

  return {
    now: now.pricePerUnit,
    was,
    change,
    // Guard the divide: a price logged at zero would otherwise read infinite.
    share: was == null || was === 0 ? null : change! / was,
    at: now.at,
    first: h[0].pricePerUnit,
    count: h.length,
  };
}

/**
 * The series to draw, oldest first, at most `limit` points.
 *
 * Just the numbers — a sparkline wants the shape, and dates on four pixels of
 * line are not readable anyway.
 */
export function series(
  log: PriceLogEntry[],
  foodId: string,
  storeId: string,
  limit = 24,
): number[] {
  return historyFor(log, foodId, storeId)
    .slice(-limit)
    .map((e) => e.pricePerUnit);
}

/** `+12%`, `−4%`, or null when there is nothing to compare against. */
export function fmtMove(move: PriceMove | null): string | null {
  if (!move || move.share == null || move.change === 0) return null;
  const pct = Math.round(Math.abs(move.share) * 100);
  // Under a percent is noise from a unit conversion, not a price rise.
  if (pct < 1) return null;
  return (move.share > 0 ? "+" : "−") + pct + "%";
}

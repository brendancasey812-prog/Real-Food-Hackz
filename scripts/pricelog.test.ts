// Reading the price history.

import { historyFor, latestMove, series, fmtMove } from "../src/lib/pricelog";
import type { PriceLogEntry } from "../src/lib/types";

let failures = 0;
function check(name: string, got: unknown, want: unknown) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g !== w) { failures++; console.log(`FAIL ${name}\n  got  ${g}\n  want ${w}`); }
  else console.log(`ok   ${name}`);
}

let n = 0;
const e = (
  foodId: string, storeId: string, pricePerUnit: number, day: number,
): PriceLogEntry => ({
  id: "e" + ++n, foodId, storeId, pricePerUnit,
  at: `2026-01-${String(day).padStart(2, "0")}T12:00:00.000Z`,
});

const log: PriceLogEntry[] = [
  e("beef", "a", 0.40, 1),
  e("beef", "b", 0.90, 2),   // another shop, must not bleed in
  e("beef", "a", 0.45, 3),
  e("rice", "a", 0.60, 4),   // another food, must not bleed in
  e("beef", "a", 0.50, 5),
];

check("history is one food at one shop, in order",
  historyFor(log, "beef", "a").map((x) => x.pricePerUnit), [0.40, 0.45, 0.50]);

check("no history reads as none", historyFor(log, "beef", "zzz"), []);
check("no move without a price", latestMove(log, "beef", "zzz"), null);

const move = latestMove(log, "beef", "a")!;
check("latest move compares the last two",
  [move.now, move.was, Math.round(move.change! * 100) / 100], [0.50, 0.45, 0.05]);
check("first price is the oldest on record", move.first, 0.40);
check("count is every change", move.count, 3);

// A first-ever price has nothing to compare against and must not invent one.
const firstOnly = latestMove([e("oil", "a", 2.0, 1)], "oil", "a")!;
check("a first price has no change", [firstOnly.was, firstOnly.change, firstOnly.share],
  [null, null, null]);
check("a first price shows no percentage", fmtMove(firstOnly), null);

// Dividing by a zero old price must not produce Infinity.
const fromZero = latestMove([e("x", "a", 0, 1), e("x", "a", 5, 2)], "x", "a")!;
check("a rise from zero has no percentage", fromZero.share, null);

check("a rise reads as a plus", fmtMove(move), "+11%");
const fall = latestMove([e("y", "a", 1.0, 1), e("y", "a", 0.5, 2)], "y", "a")!;
check("a fall reads as a minus", fmtMove(fall), "−50%");

// Sub-1% drift is rounding out of a unit conversion, not a price change.
const drift = latestMove([e("z", "a", 1.0, 1), e("z", "a", 1.004, 2)], "z", "a")!;
check("drift under a percent is not reported", fmtMove(drift), null);

check("series is the bare numbers, oldest first",
  series(log, "beef", "a"), [0.40, 0.45, 0.50]);
check("series honours its limit", series(log, "beef", "a", 2), [0.45, 0.50]);

console.log(failures === 0 ? "\nall passed" : `\n${failures} failed`);
process.exit(failures === 0 ? 0 : 1);

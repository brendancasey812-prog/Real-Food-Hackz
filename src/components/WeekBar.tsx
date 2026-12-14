"use client";

import { addWeeks, format, isSameWeek } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { weekDays } from "@/lib/week";
import { useWeekView } from "@/lib/weekview";

/**
 * The week the shopping tabs are on, and the way to change it.
 *
 * One component rather than one per page, so the Grocery list and the Price
 * index are not only showing the same week but saying it in the same words
 * and the same type — which is what makes two tabs feel like one app rather
 * than two that happen to live together.
 *
 * It writes to the shared week, so stepping forward here steps forward
 * everywhere.
 */
export function WeekBar({ right }: { right?: React.ReactNode }) {
  const { weekOffset, setWeekOffset, stepWeek } = useWeekView();
  const days = weekDays(addWeeks(new Date(), weekOffset));
  const thisWeek = isSameWeek(days[0], new Date(), { weekStartsOn: 1 });

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl card px-4 py-2.5 text-sm">
      <div className="flex items-center gap-1">
        <button
          onClick={() => stepWeek(-1)}
          aria-label="Previous week"
          className="rounded-lg p-1 text-muted transition-colors hover:bg-surface-3 hover:text-ink"
        >
          <ChevronLeft size={16} />
        </button>
        <span className="px-1 text-muted">
          Week of <span className="font-medium text-ink">{format(days[0], "MMM d")}</span>
          <span className="text-faint"> – {format(days[6], "MMM d, yyyy")}</span>
        </span>
        <button
          onClick={() => stepWeek(1)}
          aria-label="Next week"
          className="rounded-lg p-1 text-muted transition-colors hover:bg-surface-3 hover:text-ink"
        >
          <ChevronRight size={16} />
        </button>
        {!thisWeek && (
          <button
            onClick={() => setWeekOffset(0)}
            className="ml-1 rounded-lg border border-line px-2 py-0.5 text-xs font-medium text-ink-2 transition-colors hover:bg-surface-3"
          >
            This week
          </button>
        )}
      </div>
      {right}
    </div>
  );
}

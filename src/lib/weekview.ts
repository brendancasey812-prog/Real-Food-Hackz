"use client";

import { create } from "zustand";

/**
 * Which week the shopping tabs are looking at.
 *
 * Deliberately not in the persisted store. Every tab that shows a week used
 * to keep its own offset, so stepping the Grocery list forward a week and
 * then opening the Price index put you back on this one, pricing a different
 * basket than the one you were just reading. One number, shared, and they
 * agree.
 *
 * It is also deliberately not saved to disk: "the week I was looking at" is
 * true for as long as you are looking, and opening the app on Monday to find
 * it showing three weeks ago would be a bug, not a convenience.
 */
interface WeekView {
  /** Weeks from the current one. 0 is this week, -1 last, 1 next. */
  weekOffset: number;
  setWeekOffset: (n: number) => void;
  stepWeek: (by: number) => void;
}

export const useWeekView = create<WeekView>((set) => ({
  weekOffset: 0,
  setWeekOffset: (weekOffset) => set({ weekOffset }),
  stepWeek: (by) => set((s) => ({ weekOffset: s.weekOffset + by })),
}));

"use client";

import { SettingsButton } from "@/components/SettingsButton";
import { KitchenMenu } from "@/components/KitchenMenu";
import { Fridge } from "@/components/Fridge";
import { SectionTabs, KITCHEN_TABS } from "@/components/SectionTabs";

export default function Kitchen() {
  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Food Tracker</h1>
          {/* Three lines of instructions pushed the food off a phone screen.
              The short line carries the part you need; the rest is desktop. */}
          <p className="mt-1 text-sm text-muted">
            Tap a food to set how much you have.
            <span className="hidden md:inline">
              {" "}Price it, move it or edit it from the same sheet.
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <KitchenMenu context="kitchen" />
          <SettingsButton className="hidden md:flex" />
        </div>
      </header>

      <SectionTabs tabs={KITCHEN_TABS} />

      <Fridge />
    </div>
  );
}

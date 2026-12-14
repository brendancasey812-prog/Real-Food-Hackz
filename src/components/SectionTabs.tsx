"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { samePath } from "@/lib/route";

/**
 * The second row of navigation, for a section that is more than one page.
 *
 * Seven top-level tabs was six too many on a phone, and three of them were
 * really two subjects: what your food costs belongs with the food, and where
 * you shop belongs with the shopping. Grouping them halves the tab bar without
 * moving a single page — every route is where it always was, so old links and
 * bookmarks still land.
 */
export function SectionTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Section" className="mb-5 flex w-fit rounded-xl border border-line bg-surface p-0.5 text-sm">
      {tabs.map(({ href, label }) => {
        const active = samePath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${
              active
                ? "bg-gradient-to-b from-accent to-accent-deep text-on-accent shadow"
                : "text-muted hover:text-ink"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** The food you have, and what it costs — the same catalogue, two numbers. */
export const KITCHEN_TABS = [
  { href: "/kitchen", label: "Stock" },
  { href: "/costs", label: "Prices" },
];

/** What to buy, where you buy it, and what it costs there. */
export const SHOPPING_TABS = [
  { href: "/groceries", label: "List" },
  { href: "/stores", label: "Stores" },
  { href: "/price-index", label: "Price index" },
];

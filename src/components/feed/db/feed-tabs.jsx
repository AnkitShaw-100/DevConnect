"use client";

import { cn } from "@/lib/utils";

const TABS = [
  { id: "forYou", label: "For you" },
  { id: "following", label: "Following" },
];

// The two home feeds. Stays in view while the feed scrolls.
export function FeedTabs({ tab, onSelect }) {
  return (
    <div
      role="group"
      aria-label="Choose a feed"
      className="sticky top-14 z-20 flex border-b border-border bg-background/85 backdrop-blur md:top-0"
    >
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={tab === id}
          onClick={() => onSelect(id)}
          className={cn(
            "flex h-12 flex-1 justify-center text-sm outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
            tab === id ? "font-bold text-foreground" : "font-medium text-muted-foreground"
          )}
        >
          <span className="relative flex h-full items-center">
            {label}
            {tab === id && (
              <span className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-brand" aria-hidden="true" />
            )}
          </span>
        </button>
      ))}
    </div>
  );
}

"use client";

// Emoji button + popover (Milestone 17: upgraded to the full emoji-mart set).
// The heavy emoji-mart panel is code-split and only mounts once the popover is
// opened, so the dataset never weighs down the initial bundle. Picking an emoji
// calls `onPick(nativeChar)` and closes the popover.
import { useState } from "react";
import dynamic from "next/dynamic";
import { Popover } from "@base-ui/react/popover";
import { Smile } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Lazy, client-only: avoids SSR (emoji-mart touches the DOM) and keeps the
// dataset out of the first load.
const EmojiMartPanel = dynamic(() => import("@/components/feed/emoji-mart-panel"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 w-[22rem] max-w-[90vw] items-center justify-center text-sm text-muted-foreground">
      Loading emoji…
    </div>
  ),
});

/**
 * Emoji button + popover. Picking an emoji calls `onPick(emoji)` (the native
 * unicode character) and closes the popover; focus returns to the button.
 */
export function EmojiPicker({ onPick, className }) {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className={cn("rounded-full text-brand-soft-foreground hover:bg-brand-soft hover:text-brand-soft-foreground", className)}
            aria-label="Add emoji"
            title="Add emoji"
          />
        }
      >
        <Smile className="size-5" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup className="overflow-hidden rounded-2xl bg-background text-foreground shadow-[0_0_24px] shadow-foreground/15 ring-1 ring-foreground/20 outline-none">
            {open && (
              <EmojiMartPanel
                onPick={(emoji) => {
                  onPick(emoji);
                  setOpen(false);
                }}
              />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

"use client";

// The heart on posts and comments: grey outline, then a filled pink heart with
// its count, a soft pink circle on hover, and a small pop when you like. The
// caller keeps the state; other props go to the button.
import { useState } from "react";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function HeartButton({ liked, className, iconClassName = "size-4.5", children, ...props }) {
  // Pop on a change only, not for likes that were there when the page opened.
  const [before] = useState(liked);
  const [changed, setChanged] = useState(false);
  if (liked !== before && !changed) setChanged(true);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-pressed={liked}
      className={cn(
        "gap-1.5 rounded-full px-2 text-[13px] text-muted-foreground hover:bg-transparent hover:text-like disabled:opacity-100 dark:hover:bg-transparent",
        liked && "text-like",
        className
      )}
      {...props}
    >
      <span className="relative flex">
        <span
          aria-hidden="true"
          className="absolute -inset-2 rounded-full transition-colors group-hover/button:bg-like/10"
        />
        <Heart
          aria-hidden="true"
          className={cn("relative", iconClassName, liked && "fill-current", liked && changed && "motion-safe:animate-like")}
        />
      </span>
      {children}
    </Button>
  );
}

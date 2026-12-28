import { cn } from "@/lib/utils";

// Unread count. Decorative: the link's aria-label says it too. Pass a position
// (e.g. absolute) to sit it on an icon.
export function CountBadge({ count, className }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground tabular-nums",
        className
      )}
      aria-hidden="true"
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

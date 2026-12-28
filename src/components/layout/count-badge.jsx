// Unread count on a navbar icon. Decorative: the link's aria-label says it too.
export function CountBadge({ count }) {
  if (!count) return null;
  return (
    <span
      className="absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground ring-2 ring-card"
      aria-hidden="true"
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

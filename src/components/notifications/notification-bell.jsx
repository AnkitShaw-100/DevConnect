"use client";

// Navbar bell (Milestone 12). A small CLIENT island so the root layout can stay
// static (reading the session in the layout would make every page dynamic and
// undo the M11 static-page cutover). It fetches the unread count after mount,
// on window focus, and on each route change — then shows a badge and links to
// the notifications page.
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/paths";

function BellLink({ count }) {
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";
  return (
    <Link
      href={paths.notifications}
      aria-label={label}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-lg" }),
        "relative rounded-full text-muted-foreground"
      )}
    >
      <Bell className="size-5" />
      {count > 0 && (
        <span
          className="absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-brand-foreground ring-2 ring-background"
          aria-hidden="true"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

function LiveBell() {
  const [count, setCount] = useState(0);
  // This island lives in the persistent layout, so it is NOT remounted on client
  // navigation (e.g. after signing in). Re-fetching when the route changes keeps
  // the count tied to the current session, not the page it first mounted on.
  const pathname = usePathname();

  const refresh = useCallback(() => {
    fetch("/api/notifications/unread-count", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { count: 0 }))
      .then((data) => setCount(Number(data?.count) || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh, pathname]);

  return <BellLink count={count} />;
}

export function NotificationBell() {
  // usePathname() can suspend while a dynamic URL is prerendered (same reason
  // NavLink wraps it); the fallback renders the bell with no badge.
  return (
    <Suspense fallback={<BellLink count={0} />}>
      <LiveBell />
    </Suspense>
  );
}

"use client";

// Right-rail "Activity": the signed-in viewer's latest notifications. A client
// island like the bell, so the layout stays static. Logged out it renders
// nothing and makes no request.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useViewerAuth } from "@/components/providers/interactions-provider";
import { notificationMessage } from "@/data/notifications";
import { formatTimeAgo } from "@/lib/format";
import { paths } from "@/lib/paths";

function ActivityItem({ item }) {
  return (
    <li className="flex items-center gap-3">
      <UserAvatar user={item.actor} className="size-9" />
      <p className="min-w-0 flex-1 text-xs leading-relaxed text-muted-foreground">
        <Link
          href={paths.developer(item.actor.username)}
          className="font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {item.actor.name}
        </Link>{" "}
        {notificationMessage(item.type)}.{" "}
        <time dateTime={item.createdAt} className="whitespace-nowrap">
          {formatTimeAgo(item.createdAt)}
        </time>
      </p>
      {!item.read && (
        <span role="img" aria-label="Unread" className="size-2 shrink-0 rounded-full bg-brand" />
      )}
    </li>
  );
}

function LiveActivity() {
  const { authenticated } = useViewerAuth();
  const [items, setItems] = useState(null); // null = not loaded yet
  const [failed, setFailed] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const load = () =>
      fetch("/api/notifications", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Request failed"))))
        .then((data) => {
          if (!active) return;
          setItems(data.notifications ?? []);
          setFailed(false);
        })
        .catch(() => active && setFailed(true));
    load();
    window.addEventListener("focus", load);
    return () => {
      active = false;
      window.removeEventListener("focus", load);
    };
  }, [authenticated, pathname]);

  if (!authenticated) return null;

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-sm font-semibold">Activity</CardTitle>
        <CardAction>
          <Link
            href={paths.notifications}
            aria-label="See all activity"
            className="text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
          >
            See all
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent>
        {items === null ? (
          failed ? (
            <p className="text-xs text-muted-foreground">Couldn&apos;t load your activity.</p>
          ) : (
            <div role="status" aria-label="Loading activity" className="space-y-3">
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </div>
          )
        ) : items.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nothing yet. Follows, likes and comments show up here.
          </p>
        ) : (
          <ul className="space-y-4">
            {items.map((item) => (
              <ActivityItem key={item.id} item={item} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ActivityCard() {
  // usePathname() can suspend during prerender (same reason the bell wraps it).
  return (
    <Suspense fallback={null}>
      <LiveActivity />
    </Suspense>
  );
}

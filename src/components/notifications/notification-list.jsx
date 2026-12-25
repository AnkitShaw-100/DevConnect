import Link from "next/link";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { paths } from "@/lib/paths";

// What each notification type says. The actor's name is prepended as a link.
const MESSAGE = {
  FOLLOW: "started following you",
  LIKE: "liked your post",
  COMMENT: "commented on your post",
};

export function NotificationList({ items }) {
  return (
    <ul className="space-y-2">
      {items.map((n) => (
        <li key={n.id}>
          <Card
            className={cn(
              "flex flex-row items-start gap-3 p-3 shadow-xs",
              !n.read && "border-brand/40 bg-brand-soft/30"
            )}
          >
            <UserAvatar user={n.actor} className="size-9 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground">
                <Link
                  href={paths.developer(n.actor.username)}
                  className="font-semibold hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {n.actor.name}
                </Link>{" "}
                <span className="text-muted-foreground">{MESSAGE[n.type] ?? "sent you a notification"}</span>
              </p>
              {n.post && (
                <p className="mt-0.5 truncate text-sm text-muted-foreground">“{n.post.excerpt}”</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">{formatDate(n.createdAt)}</p>
            </div>
            {!n.read && (
              <span
                className="mt-1 size-2 shrink-0 rounded-full bg-brand"
                aria-label="Unread"
              />
            )}
          </Card>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";
import { Card } from "@/components/ui/card";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/paths";
import { notificationMessage } from "@/data/notifications";

export function NotificationList({ items }) {
  return (
    <ul>
      {items.map((n) => (
        <li key={n.id}>
          <Card
            className={cn(
              "flex flex-row items-start gap-3 px-4 py-3",
              !n.read && "in-[main]:bg-brand-soft"
            )}
          >
            <UserAvatar user={n.actor} className="size-10 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-foreground">
                <Link
                  href={paths.developer(n.actor.username)}
                  className="font-semibold hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {n.actor.name}
                </Link>{" "}
                <span className="text-muted-foreground">{notificationMessage(n.type)}</span>
              </p>
              {n.post && (
                <Link
                  href={paths.post(n.post.id) + (n.commentId ? `#comment-${n.commentId}` : "")}
                  className="mt-0.5 block truncate text-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
                >
                  {n.post.excerpt ? `“${n.post.excerpt}”` : "View post"}
                </Link>
              )}
              <p className="mt-1 text-xs text-muted-foreground"><TimeAgo date={n.createdAt} /></p>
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

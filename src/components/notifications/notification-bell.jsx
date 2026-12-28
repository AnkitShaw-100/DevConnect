"use client";

// Top-bar bell, for phones only: from md up Notifications is in the left panel.
import { Bell } from "lucide-react";
import { AppLink } from "@/components/shared/app-link";
import { buttonVariants } from "@/components/ui/button";
import { CountBadge } from "@/components/layout/count-badge";
import { UnreadCount } from "@/components/layout/unread-count";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/paths";

export function NotificationBell() {
  return (
    <UnreadCount kind="notifications">
      {(count) => (
        <AppLink
          href={paths.notifications}
          aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-lg" }),
            "relative rounded-full text-muted-foreground md:hidden"
          )}
        >
          <Bell className="size-5" aria-hidden="true" />
          <CountBadge count={count} className="absolute -top-0.5 -right-0.5 ring-2 ring-background" />
        </AppLink>
      )}
    </UnreadCount>
  );
}

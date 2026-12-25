import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { NotificationList } from "@/components/notifications/notification-list";
import { MarkAllReadButton } from "@/components/notifications/mark-all-read-button";
import { getOptionalUser } from "@/server/current-user";
import { listNotifications } from "@/server/services/notifications";

export const metadata = { title: "Notifications · DevConnect" };

// Signed-in notifications page (Milestone 12). Dynamic — reads the session and
// the database. Visiting it does NOT mark anything read (that's an explicit
// button), so the page is a pure read.
export default async function Page() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const notifications = await listNotifications(user);
  const hasUnread = notifications.some((n) => !n.read);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <PageHeader title="Notifications" description="Follows, likes and comments on your posts." />
        {hasUnread && <MarkAllReadButton />}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="When someone follows you or reacts to your posts, it'll show up here."
        />
      ) : (
        <NotificationList items={notifications} />
      )}
    </div>
  );
}

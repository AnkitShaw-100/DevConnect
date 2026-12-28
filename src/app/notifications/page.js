import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { NotificationList } from "@/components/notifications/notification-list";
import { MarkSeen } from "@/components/notifications/mark-seen";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getOptionalUser } from "@/server/current-user";
import { listNotifications } from "@/server/services/notifications";

export const metadata = { title: "Notifications" };

// Signed-in notifications page (Milestone 12). Dynamic — reads the session and
// the database. Opening it marks everything listed as seen (MarkSeen).
async function NotificationsContent() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const notifications = await listNotifications(user);
  const hasUnread = notifications.some((n) => !n.read);

  return (
    <div>
      <PageHeader title="Notifications" description="Follows, likes and comments on your posts." />
      {/* Up to the newest one shown: anything arriving later stays unread. */}
      {hasUnread && <MarkSeen upTo={notifications[0].createdAt} />}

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

// The boundary lets Next.js show the skeleton at once while the content above
// waits for the session and the database.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <NotificationsContent />
    </Suspense>
  );
}

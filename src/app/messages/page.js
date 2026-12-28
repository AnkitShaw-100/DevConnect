import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ChatApp } from "@/components/chat/chat-app";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getOptionalUser } from "@/server/current-user";
import { listConversations, listFollowedUsers, listFollowers } from "@/server/services/chat";

export const metadata = { title: "Messages" };

// Signed-in messages page (Milestone 20). Dynamic — reads the session and the
// database. Renders the server-loaded inbox into the client ChatApp, which polls
// for updates and opens threads. Logged-out visitors are sent to /login.
async function MessagesContent() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const [conversations, following, followers] = await Promise.all([
    listConversations(user),
    listFollowedUsers(user),
    listFollowers(user),
  ]);
  return (
    <ChatApp initialConversations={conversations} initialContacts={{ following, followers }} />
  );
}

// The boundary lets Next.js show the skeleton at once while the content above
// waits for the session and the database.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MessagesContent />
    </Suspense>
  );
}

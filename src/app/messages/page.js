import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ChatApp } from "@/components/chat/chat-app";
import { getOptionalUser } from "@/server/current-user";
import { listConversations } from "@/server/services/chat";

export const metadata = { title: "Messages" };

// Signed-in messages page (Milestone 20). Dynamic — reads the session and the
// database. Renders the server-loaded inbox into the client ChatApp, which polls
// for updates and opens threads. Logged-out visitors are sent to /login.
export default async function Page() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const conversations = await listConversations(user);
  return <ChatApp initialConversations={conversations} />;
}

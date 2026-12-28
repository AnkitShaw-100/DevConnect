// GET /api/conversations — the signed-in user's inbox (conversations with last
// message + unread count), polled by the messages page. Signed-in only.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { listConversations } from "@/server/services/chat";

export const GET = handle(async (request) => {
  new URL(request.url); // keep request-time (never prerendered); reads the session
  const user = await getCurrentUser();
  return json({ conversations: await listConversations(user) });
});

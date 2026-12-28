// GET /api/messages/unread-count — the number on the navbar messages island.
// Public on purpose: signed-out returns { count: 0 } (never 401), so the client
// island can call it unconditionally without a console error (same as the bell).
import { handle, json } from "@/server/http";
import { getOptionalUser } from "@/server/current-user";
import { unreadConversationCount } from "@/server/services/chat";

export const GET = handle(async (request) => {
  new URL(request.url); // keep request-time (session read, never prerendered)
  const user = await getOptionalUser();
  const count = user ? await unreadConversationCount(user) : 0;
  return json({ count });
});

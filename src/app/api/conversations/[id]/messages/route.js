// GET /api/conversations/[id]/messages — messages in a conversation, oldest
// first. Pass ?after=<messageId> to fetch only newer messages (polling). The
// service enforces that the caller is a member (404 otherwise).
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { listMessages } from "@/server/services/chat";

export const GET = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  const { id } = await params;
  const after = new URL(request.url).searchParams.get("after") || undefined;
  return json({ messages: await listMessages(user, id, { after }) });
});

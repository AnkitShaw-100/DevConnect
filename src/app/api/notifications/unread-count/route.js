// GET /api/notifications/unread-count — the number on the navbar bell island.
// Public on purpose: signed-out returns { count: 0 } (never 401), so the client
// island can call it unconditionally without producing a console error.
import { handle, json } from "@/server/http";
import { getOptionalUser } from "@/server/current-user";
import { countUnread } from "@/server/services/notifications";

export const GET = handle(async (request) => {
  // Reading the request URL keeps this request-time (never prerendered), the
  // same pattern as the other GET routes — otherwise this GET gets statically
  // prerendered to the build-time { count: 0 } and every signed-in caller sees
  // zero. It reads the session, so it must run per-request.
  new URL(request.url);
  const user = await getOptionalUser();
  const count = user ? await countUnread(user) : 0;
  return json({ count });
});

// GET /api/notifications — the signed-in user's latest few notifications, for
// the right-rail Activity card. The full list is the /notifications page.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { listNotifications } from "@/server/services/notifications";

export const GET = handle(async (request) => {
  new URL(request.url); // mark request-time (never prerendered)
  const user = await getCurrentUser();
  return json({ notifications: await listNotifications(user, { limit: 4 }) });
});

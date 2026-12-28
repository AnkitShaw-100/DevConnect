// GET /api/users/suggested — a few people the signed-in user doesn't follow
// yet, for the right-rail "Suggested for you" card.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { listSuggestedDevelopers } from "@/server/services/users";

export const GET = handle(async (request) => {
  new URL(request.url); // mark request-time (never prerendered)
  const user = await getCurrentUser();
  return json({ users: await listSuggestedDevelopers(user, { limit: 5 }) });
});

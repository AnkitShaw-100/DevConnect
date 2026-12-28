// GET /api/users/search?q= — real users matching the query (username or name),
// for the "new message" people picker. Signed-in only and rate-limited (it's a
// search). Excludes the caller and login-less corpus accounts.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { searchUsers } from "@/server/services/chat";

export const GET = handle(async (request) => {
  const url = new URL(request.url); // mark request-time (never prerendered)
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const q = url.searchParams.get("q") || "";
  return json({ users: await searchUsers(user, q) });
});

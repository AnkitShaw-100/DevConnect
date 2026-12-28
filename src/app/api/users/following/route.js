// GET /api/users/following — people the signed-in user follows, and people who
// follow them, whom they can message: the "new message" picker's lists before
// anything is searched.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { listFollowedUsers, listFollowers } from "@/server/services/chat";

export const GET = handle(async (request) => {
  new URL(request.url); // mark request-time (never prerendered)
  const user = await getCurrentUser();
  const [users, followers] = await Promise.all([listFollowedUsers(user), listFollowers(user)]);
  return json({ users, followers });
});

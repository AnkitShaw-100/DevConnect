// /api/developers/[username]/follow — follow (POST) and unfollow (DELETE).
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { followUser, unfollowUser } from "@/server/services/follows";

export const POST = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { username } = await params;
  return json(await followUser(user, username));
});

export const DELETE = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { username } = await params;
  return json(await unfollowUser(user, username));
});

// /api/posts/[id]/likes — react (POST, body { type }, a plain like without one)
// and take it back (DELETE). Both idempotent.
import { handle, json, readJson } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { likePost, unlikePost } from "@/server/services/likes";

export const POST = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { id } = await params;
  return json(await likePost(user, id, await readJson(request)));
});

export const DELETE = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { id } = await params;
  return json(await unlikePost(user, id));
});

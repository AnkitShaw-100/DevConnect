// /api/posts/[id]/likes — like (POST) and unlike (DELETE). Both idempotent.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { likePost, unlikePost } from "@/server/services/likes";

export const POST = handle(async (_request, { params }) => {
  const user = await getCurrentUser();
  const { id } = await params;
  return json(await likePost(user, id));
});

export const DELETE = handle(async (_request, { params }) => {
  const user = await getCurrentUser();
  const { id } = await params;
  return json(await unlikePost(user, id));
});

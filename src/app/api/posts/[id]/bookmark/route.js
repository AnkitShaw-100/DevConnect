// /api/posts/[id]/bookmark — bookmark (POST) and unbookmark (DELETE). Private
// to the signed-in user; both idempotent.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { bookmarkPost, unbookmarkPost } from "@/server/services/bookmarks";

export const POST = handle(async (_request, { params }) => {
  const user = await getCurrentUser();
  const { id } = await params;
  return json(await bookmarkPost(user, id));
});

export const DELETE = handle(async (_request, { params }) => {
  const user = await getCurrentUser();
  const { id } = await params;
  return json(await unbookmarkPost(user, id));
});

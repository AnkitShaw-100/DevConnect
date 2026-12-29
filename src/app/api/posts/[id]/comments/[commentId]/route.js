// /api/posts/[id]/comments/[commentId] — edit a comment (its author), or delete it
// (its author, the post's author, or an admin). Authorization is enforced in the service.
import { handle, json, readJson } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { deleteComment, editComment } from "@/server/services/comments";

export const PATCH = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.comment, request, user);
  const { commentId } = await params;
  return json(await editComment(user, commentId, await readJson(request)));
});

export const DELETE = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { commentId } = await params;
  return json(await deleteComment(user, commentId));
});

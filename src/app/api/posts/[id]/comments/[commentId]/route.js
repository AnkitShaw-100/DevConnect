// /api/posts/[id]/comments/[commentId] — delete a comment (owner, post author,
// or admin). Authorization is enforced in the service.
import { handle, json } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { deleteComment } from "@/server/services/comments";

export const DELETE = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { commentId } = await params;
  return json(await deleteComment(user, commentId));
});

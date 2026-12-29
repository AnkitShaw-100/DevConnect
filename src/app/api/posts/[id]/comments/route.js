// /api/posts/[id]/comments — list and add comments.
import { handle, json, readJson } from "@/server/http";
import { getCurrentUser, getOptionalUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { addComment, listComments } from "@/server/services/comments";

export const GET = handle(async (_request, { params }) => {
  const { id } = await params;
  return json(await listComments(id, await getOptionalUser()));
});

export const POST = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.comment, request, user);
  const { id } = await params;
  const comment = await addComment(user, id, await readJson(request));
  return json(comment, { status: 201 });
});

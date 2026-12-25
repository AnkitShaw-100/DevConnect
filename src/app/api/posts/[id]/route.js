// /api/posts/[id] — one post: read, edit, delete.
import { handle, json, readJson } from "@/server/http";
import { getCurrentUser, getOptionalUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { deletePost, getPost, updatePost } from "@/server/services/posts";

// Public read; writes below require a signed-in user.
export const GET = handle(async (_request, { params }) => {
  const user = await getOptionalUser();
  const { id } = await params;
  return json(await getPost(user, id));
});

// PATCH { content } — author only (enforced in the service).
export const PATCH = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { id } = await params;
  return json(await updatePost(user, id, await readJson(request)));
});

// DELETE — author only.
export const DELETE = handle(async (request, { params }) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.write, request, user);
  const { id } = await params;
  return json(await deletePost(user, id));
});

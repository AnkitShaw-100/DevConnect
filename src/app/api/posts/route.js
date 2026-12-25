// /api/posts — the feed collection.
import { handle, json, readJson } from "@/server/http";
import { getCurrentUser, getOptionalUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { createPost, listFeed } from "@/server/services/posts";

// GET /api/posts?cursor=<id>&limit=<n>  -> newest-first page of posts.
// Public: readable logged-out; the viewer (if any) adds liked/bookmarked flags.
export const GET = handle(async (request) => {
  const user = await getOptionalUser();
  const url = new URL(request.url); // reading the URL keeps this request-time
  const data = await listFeed(user, {
    cursor: url.searchParams.get("cursor") || undefined,
    limit: url.searchParams.get("limit") || undefined,
  });
  return json(data);
});

// POST /api/posts  { content, images? }  -> 201 created post
export const POST = handle(async (request) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.post, request, user);
  const post = await createPost(user, await readJson(request));
  return json(post, { status: 201 });
});

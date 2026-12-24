// Bookmark service: bookmark / unbookmark a post, and list the viewer's own
// bookmarks. Bookmarks are PRIVATE (only the owner sees them), so there's no
// public count to keep consistent — the state is just bookmarkedByViewer. Both
// writes are idempotent, so the client can safely retry; the composite primary
// key (userId, postId) dedupes at the database level.
import { prisma } from "../../lib/db.js";
import { notFound } from "../errors.js";
import { serializePost } from "../serialize.js";
import { postInclude } from "./posts.js";

async function assertPostExists(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post not found.");
}

async function bookmarkState(postId, userId) {
  const mine = await prisma.bookmark.findUnique({
    where: { userId_postId: { userId, postId } },
    select: { userId: true },
  });
  return { postId, bookmarkedByViewer: Boolean(mine) };
}

export async function bookmarkPost(user, postId) {
  await assertPostExists(postId);
  // upsert = no error if already bookmarked (idempotent).
  await prisma.bookmark.upsert({
    where: { userId_postId: { userId: user.id, postId } },
    update: {},
    create: { userId: user.id, postId },
  });
  return bookmarkState(postId, user.id);
}

export async function unbookmarkPost(user, postId) {
  await assertPostExists(postId);
  await prisma.bookmark.deleteMany({ where: { userId: user.id, postId } }); // no error if absent
  return bookmarkState(postId, user.id);
}

// The viewer's bookmarked posts, most-recently-bookmarked first. Serialized to
// the same shape as the feed (viewer flags scoped to this user).
export async function listBookmarkedPosts(user, { limit = 20 } = {}) {
  const take = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const rows = await prisma.bookmark.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take,
    include: { post: { include: postInclude(user.id) } },
  });
  return rows.map((row) => serializePost(row.post));
}

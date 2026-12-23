// Like service: like / unlike a post. Both operations are idempotent, so the
// client can safely retry.
import { prisma } from "../../lib/db.js";
import { notFound } from "../errors.js";

async function assertPostExists(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post not found.");
}

async function likeState(postId, userId) {
  const [count, mine] = await Promise.all([
    prisma.like.count({ where: { postId } }),
    prisma.like.findUnique({ where: { userId_postId: { userId, postId } }, select: { userId: true } }),
  ]);
  return { postId, likes: count, likedByViewer: Boolean(mine) };
}

export async function likePost(user, postId) {
  await assertPostExists(postId);
  // upsert = no error if already liked (idempotent).
  await prisma.like.upsert({
    where: { userId_postId: { userId: user.id, postId } },
    update: {},
    create: { userId: user.id, postId },
  });
  return likeState(postId, user.id);
}

export async function unlikePost(user, postId) {
  await assertPostExists(postId);
  await prisma.like.deleteMany({ where: { userId: user.id, postId } }); // no error if absent
  return likeState(postId, user.id);
}

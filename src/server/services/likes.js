// Like service: like / unlike a post. Both operations are idempotent, so the
// client can safely retry.
import { prisma } from "../../lib/db.js";
import { notFound } from "../errors.js";
import { createNotification, removeLikeNotification } from "./notifications.js";

// Fetch the post (with its author, the notification recipient) or 404.
async function postOrThrow(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
  if (!post) throw notFound("Post not found.");
  return post;
}

async function likeState(postId, userId) {
  const [count, mine] = await Promise.all([
    prisma.like.count({ where: { postId } }),
    prisma.like.findUnique({ where: { userId_postId: { userId, postId } }, select: { userId: true } }),
  ]);
  return { postId, likes: count, likedByViewer: Boolean(mine) };
}

export async function likePost(user, postId) {
  const post = await postOrThrow(postId);
  // createMany + skipDuplicates is idempotent AND tells us (via count) whether
  // this was a NEW like — so we notify the author exactly once, never on a retry.
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.like.createMany({
      data: { userId: user.id, postId },
      skipDuplicates: true,
    });
    if (count > 0) {
      await createNotification(tx, {
        recipientId: post.authorId,
        actorId: user.id,
        type: "LIKE",
        postId,
      });
    }
  });
  return likeState(postId, user.id);
}

export async function unlikePost(user, postId) {
  const post = await postOrThrow(postId);
  await prisma.$transaction(async (tx) => {
    await tx.like.deleteMany({ where: { userId: user.id, postId } }); // no error if absent
    // Undo-consistency: drop the "liked your post" notification too.
    await removeLikeNotification(tx, { recipientId: post.authorId, actorId: user.id, postId });
  });
  return likeState(postId, user.id);
}

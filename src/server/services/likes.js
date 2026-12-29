// Like service: react to a post, or take the reaction back. A like is the plain
// reaction; since Milestone 22 there are others (src/lib/reactions.js), one per
// person. Both operations are idempotent, so the client can safely retry.
import { prisma } from "../../lib/db.js";
import { parse, reactionSchema } from "../../lib/schemas.js";
import { totalReactions } from "../../lib/reactions.js";
import { notFound } from "../errors.js";
import { createNotification, removeLikeNotification } from "./notifications.js";

// Fetch the post (with its author, the notification recipient) or 404.
async function postOrThrow(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
  if (!post) throw notFound("Post not found.");
  return post;
}

async function likeState(postId, userId) {
  const [groups, mine] = await Promise.all([
    prisma.like.groupBy({ by: ["type"], where: { postId }, _count: true }),
    prisma.like.findUnique({ where: { userId_postId: { userId, postId } }, select: { type: true } }),
  ]);
  const reactions = Object.fromEntries(groups.map((group) => [group.type, group._count]));
  return {
    postId,
    likes: totalReactions(reactions),
    likedByViewer: Boolean(mine),
    reactions,
    viewerReaction: mine?.type ?? null,
  };
}

export async function likePost(user, postId, input = {}) {
  const { type } = parse(reactionSchema, input);
  const post = await postOrThrow(postId);
  // createMany + skipDuplicates is idempotent AND tells us (via count) whether
  // this was a NEW reaction — so we notify the author exactly once, never on a
  // retry or a change of mind.
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.like.createMany({
      data: { userId: user.id, postId, type },
      skipDuplicates: true,
    });
    if (count > 0) {
      await createNotification(tx, {
        recipientId: post.authorId,
        actorId: user.id,
        type: "LIKE",
        postId,
      });
    } else {
      await tx.like.updateMany({ where: { userId: user.id, postId }, data: { type } });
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

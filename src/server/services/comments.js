// Comment service: comments on a post, replies to them, and reactions.
import { prisma } from "../../lib/db.js";
import { createCommentSchema, parse, reactionSchema } from "../../lib/schemas.js";
import { forbidden, notFound } from "../errors.js";
import { serializeComment } from "../serialize.js";
import { createNotification } from "./notifications.js";

async function assertPostExists(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post not found.");
}

// A post's comments and replies, oldest first, with how many of each reaction
// they have and the viewer's own (viewer null = signed out).
export async function listComments(postId, viewer = null) {
  await assertPostExists(postId);
  const [comments, groups, mine] = await Promise.all([
    prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: "asc" },
      include: { author: true },
    }),
    prisma.commentReaction.groupBy({
      by: ["commentId", "type"],
      where: { comment: { postId } },
      _count: true,
    }),
    viewer
      ? prisma.commentReaction.findMany({
          where: { userId: viewer.id, comment: { postId } },
          select: { commentId: true, type: true },
        })
      : [],
  ]);

  const reactions = {};
  for (const { commentId, type, _count } of groups) (reactions[commentId] ??= {})[type] = _count;
  const own = new Map(mine.map((row) => [row.commentId, row.type]));
  return comments.map((comment) =>
    serializeComment(comment, {
      reactions: reactions[comment.id],
      viewerReaction: own.get(comment.id),
    })
  );
}

// Comment on a post or, with `parentId`, answer another comment on it.
export async function addComment(author, postId, input) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true, authorId: true } });
  if (!post) throw notFound("Post not found.");
  const data = parse(createCommentSchema, input);
  const parent = data.parentId ? await commentOrThrow(data.parentId) : null;
  // Same answer as for a missing one: a reply can't reach into another post.
  if (parent && parent.postId !== postId) throw notFound("Comment not found.");

  // Comment + notifications together: they carry the comment id, so deleting the
  // comment later takes them away too (undo-consistency).
  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: { content: data.content, postId, authorId: author.id, parentId: parent?.id ?? null },
      include: { author: true },
    });
    const about = { actorId: author.id, postId, commentId: created.id };
    if (parent) await createNotification(tx, { ...about, recipientId: parent.authorId, type: "REPLY" });
    // Answering the post's own author is one event for them, not two.
    if (post.authorId !== parent?.authorId) {
      await createNotification(tx, { ...about, recipientId: post.authorId, type: "COMMENT" });
    }
    return created;
  });
  return serializeComment(comment);
}

async function commentOrThrow(commentId) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { id: true, authorId: true, postId: true, deletedAt: true },
  });
  if (!comment || comment.deletedAt) throw notFound("Comment not found.");
  return comment;
}

// --- Reactions (Milestone 22) -----------------------------------------------
async function reactionState(commentId, userId) {
  const [groups, mine] = await Promise.all([
    prisma.commentReaction.groupBy({ by: ["type"], where: { commentId }, _count: true }),
    prisma.commentReaction.findUnique({
      where: { userId_commentId: { userId, commentId } },
      select: { type: true },
    }),
  ]);
  return {
    commentId,
    reactions: Object.fromEntries(groups.map((group) => [group.type, group._count])),
    viewerReaction: mine?.type ?? null,
  };
}

// One reaction per person; reacting again changes it. Notifies only the first
// time, like likePost.
export async function reactToComment(user, commentId, input = {}) {
  const { type } = parse(reactionSchema, input);
  const comment = await commentOrThrow(commentId);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.commentReaction.createMany({
      data: { userId: user.id, commentId, type },
      skipDuplicates: true,
    });
    if (count > 0) {
      await createNotification(tx, {
        recipientId: comment.authorId,
        actorId: user.id,
        type: "COMMENT_REACTION",
        postId: comment.postId,
        commentId,
      });
    } else {
      await tx.commentReaction.updateMany({ where: { userId: user.id, commentId }, data: { type } });
    }
  });
  return reactionState(commentId, user.id);
}

export async function removeCommentReaction(user, commentId) {
  await commentOrThrow(commentId);
  await prisma.$transaction([
    prisma.commentReaction.deleteMany({ where: { userId: user.id, commentId } }), // no error if absent
    prisma.notification.deleteMany({
      where: { actorId: user.id, commentId, type: "COMMENT_REACTION" },
    }),
  ]);
  return reactionState(commentId, user.id);
}

// Delete a comment. The comment's author can delete their own; the author of
// the POST can moderate comments on their post; an ADMIN can delete any.
// Ownership is enforced on the server, never trusted from the client. With replies
// below it the comment is emptied but keeps its place (`kept`), so nobody else's
// words disappear; the last reply to go takes the empty placeholder with it.
export async function deleteComment(user, commentId) {
  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: {
      id: true,
      authorId: true,
      postId: true,
      parentId: true,
      deletedAt: true,
      post: { select: { authorId: true } },
    },
  });
  if (!comment || comment.deletedAt) throw notFound("Comment not found.");

  const isCommentAuthor = comment.authorId === user.id;
  const isPostAuthor = comment.post.authorId === user.id;
  const isAdmin = user.accountRole === "ADMIN";
  if (!isCommentAuthor && !isPostAuthor && !isAdmin) {
    throw forbidden("You can't delete this comment.");
  }

  const kept = await prisma.$transaction(async (tx) => {
    if ((await tx.comment.count({ where: { parentId: commentId } })) > 0) {
      await tx.comment.update({
        where: { id: commentId },
        data: { content: "", deletedAt: new Date() },
      });
      await tx.commentReaction.deleteMany({ where: { commentId } });
      await tx.notification.deleteMany({ where: { commentId } });
      return true;
    }
    await tx.comment.delete({ where: { id: commentId } });
    // Clear placeholders above that nothing answers any more.
    let above = comment.parentId;
    while (above) {
      const parent = await tx.comment.findUnique({
        where: { id: above },
        select: { parentId: true, deletedAt: true, _count: { select: { replies: true } } },
      });
      if (!parent?.deletedAt || parent._count.replies > 0) break;
      await tx.comment.delete({ where: { id: above } });
      above = parent.parentId;
    }
    return false;
  });
  return { id: comment.id, postId: comment.postId, kept };
}

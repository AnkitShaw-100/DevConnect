// Comment service: comments on a post, replies to them, and likes. Likes
// are CommentReaction rows of type LIKE, the only reaction the app offers.
import { prisma } from "../../lib/db.js";
import { createCommentSchema, editCommentSchema, parse } from "../../lib/schemas.js";
import { forbidden, notFound } from "../errors.js";
import { serializeComment } from "../serialize.js";
import { createNotification } from "./notifications.js";

async function assertPostExists(postId) {
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } });
  if (!post) throw notFound("Post not found.");
}

// A post's comments and replies, oldest first, with their likes and
// whether the viewer is among them (viewer null = signed out).
export async function listComments(postId, viewer = null) {
  await assertPostExists(postId);
  const [comments, groups, mine] = await Promise.all([
    prisma.comment.findMany({
      where: { postId },
      orderBy: { createdAt: "asc" },
      include: { author: true },
    }),
    prisma.commentReaction.groupBy({
      by: ["commentId"],
      where: { comment: { postId } },
      _count: true,
    }),
    viewer
      ? prisma.commentReaction.findMany({
          where: { userId: viewer.id, comment: { postId } },
          select: { commentId: true },
        })
      : [],
  ]);

  const likes = new Map(groups.map((group) => [group.commentId, group._count]));
  const liked = new Set(mine.map((row) => row.commentId));
  return comments.map((comment) =>
    serializeComment(comment, {
      likes: likes.get(comment.id),
      likedByViewer: liked.has(comment.id),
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

  // To add to your own comment, you edit it.
  if (parent?.authorId === author.id) throw forbidden("You can't reply to your own comment.");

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

// --- Likes (Milestone 22) ---------------------------------------------------
async function likeState(commentId, userId) {
  const [likes, mine] = await Promise.all([
    prisma.commentReaction.count({ where: { commentId } }),
    prisma.commentReaction.count({ where: { userId, commentId } }),
  ]);
  return { commentId, likes, likedByViewer: mine > 0 };
}

// Idempotent, and notifies only the first time, like likePost.
export async function likeComment(user, commentId) {
  const comment = await commentOrThrow(commentId);
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.commentReaction.createMany({
      data: { userId: user.id, commentId, type: "LIKE" },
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
    }
  });
  return likeState(commentId, user.id);
}

export async function unlikeComment(user, commentId) {
  await commentOrThrow(commentId);
  await prisma.$transaction([
    prisma.commentReaction.deleteMany({ where: { userId: user.id, commentId } }), // no error if absent
    prisma.notification.deleteMany({
      where: { actorId: user.id, commentId, type: "COMMENT_REACTION" },
    }),
  ]);
  return likeState(commentId, user.id);
}

// Only its author can change what a comment says: moderators may delete, not
// put words in someone's mouth.
export async function editComment(user, commentId, input) {
  const { content } = parse(editCommentSchema, input);
  const comment = await commentOrThrow(commentId);
  if (comment.authorId !== user.id) throw forbidden("You can only edit your own comments.");
  // `deletedAt` again, so an edit never refills a comment deleted meanwhile.
  const { count } = await prisma.comment.updateMany({
    where: { id: commentId, deletedAt: null },
    data: { content },
  });
  if (count === 0) throw notFound("Comment not found.");
  return { id: commentId, content };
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

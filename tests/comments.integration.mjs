// Integration tests for Milestone 22: likes on comments, and replies. Needs a migrated database. Actors use the username prefix "m22_";
// deleting them cascades everything they made.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import {
  addComment,
  deleteComment,
  editComment,
  listComments,
  likeComment,
  unlikeComment,
} from "../src/server/services/comments.js";
import { listNotifications } from "../src/server/services/notifications.js";

let author, ann, ben;

const makeUser = (name) =>
  prisma.user.create({
    data: {
      username: `m22_${name}_${Date.now()}`,
      name: `M22 ${name}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
const cleanup = () => prisma.user.deleteMany({ where: { username: { startsWith: "m22_" } } });
const newPost = () => posts.createPost(author, { content: "a post" });
const noticesFor = (recipient, commentId) =>
  prisma.notification.findMany({
    where: { recipientId: recipient.id, commentId },
    select: { type: true, actorId: true },
  });
const notFound = (error) => error.status === 404;

before(async () => {
  await cleanup();
  [author, ann, ben] = await Promise.all(["author", "ann", "ben"].map(makeUser));
});
after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("comment likes: one each, repeatable, removable, and told to its author once", async () => {
  const post = await newPost();
  const comment = await addComment(ann, post.id, { content: "hello" });
  await likeComment(ben, comment.id);
  assert.deepEqual(await likeComment(ben, comment.id), { commentId: comment.id, likes: 1, likedByViewer: true });
  assert.deepEqual(await noticesFor(ann, comment.id), [{ type: "COMMENT_REACTION", actorId: ben.id }]);

  assert.equal((await likeComment(author, comment.id)).likes, 2);
  const seenBy = async (viewer) => {
    const [seen] = await listComments(post.id, viewer);
    return [seen.likes, seen.likedByViewer];
  };
  assert.deepEqual(await seenBy(ben), [2, true]);
  assert.deepEqual(await seenBy(ann), [2, false]);
  assert.deepEqual(await seenBy(null), [2, false]);

  await unlikeComment(author, comment.id);
  await unlikeComment(ben, comment.id);
  assert.equal((await unlikeComment(ben, comment.id)).likes, 0); // again: no error
  assert.deepEqual(await noticesFor(ann, comment.id), []);

  await likeComment(ann, comment.id); // your own comment notifies nobody
  assert.deepEqual(await noticesFor(ann, comment.id), []);
  await assert.rejects(likeComment(ben, "nope"), notFound);
});

test("a reply tells the person answered and the post's author, each once", async () => {
  const post = await newPost();
  const top = await addComment(ann, post.id, { content: "top" });
  const reply = await addComment(ben, post.id, { content: "reply", parentId: top.id });
  assert.equal(reply.parentId, top.id);
  assert.deepEqual((await noticesFor(ann, reply.id)).map((n) => n.type), ["REPLY"]);
  assert.deepEqual((await noticesFor(author, reply.id)).map((n) => n.type), ["COMMENT"]);

  const byAuthor = await addComment(author, post.id, { content: "hi", parentId: reply.id });
  const toAuthor = await addComment(ann, post.id, { content: "yo", parentId: byAuthor.id });
  assert.deepEqual((await noticesFor(author, toAuthor.id)).map((n) => n.type), ["REPLY"]);
  assert.ok((await listNotifications(ann)).some((n) => n.type === "REPLY" && n.commentId === reply.id));
});

test("a reply can't point at another post's comment or a missing one", async () => {
  const [one, two] = [await newPost(), await newPost()];
  const elsewhere = await addComment(ann, one.id, { content: "there" });
  await assert.rejects(addComment(ben, two.id, { content: "x", parentId: elsewhere.id }), notFound);
  await assert.rejects(addComment(ben, two.id, { content: "x", parentId: "nope" }), notFound);
});

test("deleting a comment with replies empties it and keeps the replies", async () => {
  const post = await newPost();
  const top = await addComment(ann, post.id, { content: "secret words" });
  const reply = await addComment(ben, post.id, { content: "reply", parentId: top.id });
  await likeComment(ben, top.id);

  await assert.rejects(deleteComment(ben, top.id), (e) => e.status === 403);
  assert.equal((await deleteComment(ann, top.id)).kept, true);
  const [placeholder, kept] = await listComments(post.id, ben);
  assert.deepEqual(
    [placeholder.deleted, placeholder.content, placeholder.author, placeholder.likes],
    [true, "", null, 0]
  );
  assert.equal(kept.content, "reply");
  assert.equal((await prisma.comment.findUnique({ where: { id: top.id } })).content, "");
  assert.equal((await posts.getPost(null, post.id)).counts.comments, 1); // the placeholder doesn't count

  // Nothing more can be done to it.
  await assert.rejects(deleteComment(ann, top.id), notFound);
  await assert.rejects(likeComment(ben, top.id), notFound);
  await assert.rejects(addComment(ben, post.id, { content: "x", parentId: top.id }), notFound);

  // The last reply takes the empty placeholder with it.
  assert.equal((await deleteComment(ben, reply.id)).kept, false);
  assert.deepEqual(await listComments(post.id), []);
});

test("you can't reply to your own comment, but others can, and you can answer them", async () => {
  const post = await newPost();
  const mine = await addComment(ann, post.id, { content: "first" });
  await assert.rejects(addComment(ann, post.id, { content: "x", parentId: mine.id }), (e) => e.status === 403);
  const theirs = await addComment(ben, post.id, { content: "hi", parentId: mine.id });
  assert.equal((await addComment(ann, post.id, { content: "hello", parentId: theirs.id })).parentId, theirs.id);
});

test("only its author can edit a comment, and not into nothing or once deleted", async () => {
  const post = await newPost();
  const mine = await addComment(ann, post.id, { content: "tpyo" });
  assert.deepEqual(await editComment(ann, mine.id, { content: "  typo " }), { id: mine.id, content: "typo" });
  assert.equal((await listComments(post.id))[0].content, "typo");

  const refused = (e) => e.status === 403;
  await assert.rejects(editComment(ben, mine.id, { content: "x" }), refused);
  await assert.rejects(editComment(author, mine.id, { content: "x" }), refused); // the post's author can only delete
  await assert.rejects(editComment(ann, mine.id, { content: "   " }));
  await assert.rejects(editComment(ann, "nope", { content: "x" }), notFound);

  await addComment(ben, post.id, { content: "reply", parentId: mine.id });
  await deleteComment(ann, mine.id);
  await assert.rejects(editComment(ann, mine.id, { content: "back" }), notFound);
  assert.equal((await listComments(post.id))[0].content, "");
});

test("replies outlive the account they answered", async () => {
  const gone = await makeUser("gone");
  const post = await newPost();
  const top = await addComment(gone, post.id, { content: "bye" });
  await addComment(ben, post.id, { content: "still here", parentId: top.id });
  await prisma.user.delete({ where: { id: gone.id } });
  const left = await listComments(post.id);
  assert.deepEqual(left.map((c) => [c.content, c.parentId]), [["still here", null]]);
});

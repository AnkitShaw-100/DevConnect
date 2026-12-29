// Integration tests for Milestone 22: reactions on posts and comments, and
// replies. Needs a migrated database. Actors use the username prefix "m22_";
// deleting them cascades everything they made.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as likes from "../src/server/services/likes.js";
import {
  addComment,
  deleteComment,
  listComments,
  reactToComment,
  removeCommentReaction,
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

test("a person has one reaction per post; changing it keeps the total and one notification", async () => {
  const post = await newPost();
  await likes.likePost(ann, post.id);
  await likes.likePost(ben, post.id, { type: "WOW" });
  const changed = await likes.likePost(ann, post.id, { type: "CELEBRATE" });
  assert.equal(changed.likes, 2);
  assert.deepEqual(changed.reactions, { CELEBRATE: 1, WOW: 1 });
  assert.equal(changed.viewerReaction, "CELEBRATE");
  assert.equal(await prisma.notification.count({ where: { postId: post.id, actorId: ann.id } }), 1);

  const seen = await posts.getPost(ann, post.id);
  assert.deepEqual([seen.reactions, seen.viewerReaction, seen.counts.likes], [changed.reactions, "CELEBRATE", 2]);
  const signedOut = await posts.getPost(null, post.id);
  assert.deepEqual([signedOut.reactions, signedOut.viewerReaction], [changed.reactions, null]);

  assert.deepEqual((await likes.unlikePost(ann, post.id)).reactions, { WOW: 1 });
  await assert.rejects(likes.likePost(ann, post.id, { type: "ANGRY" }), (e) => e.name === "ZodError" || e.status === 400);
});

test("comment reactions: one each, changeable, removable, and told to its author", async () => {
  const post = await newPost();
  const comment = await addComment(ann, post.id, { content: "hello" });
  await reactToComment(ben, comment.id);
  const state = await reactToComment(ben, comment.id, { type: "FUNNY" });
  assert.deepEqual(state, { commentId: comment.id, reactions: { FUNNY: 1 }, viewerReaction: "FUNNY" });
  assert.deepEqual(await noticesFor(ann, comment.id), [{ type: "COMMENT_REACTION", actorId: ben.id }]);

  const [forBen] = await listComments(post.id, ben);
  assert.deepEqual([forBen.reactions, forBen.viewerReaction], [{ FUNNY: 1 }, "FUNNY"]);
  assert.equal((await listComments(post.id))[0].viewerReaction, null);

  await removeCommentReaction(ben, comment.id);
  assert.deepEqual((await removeCommentReaction(ben, comment.id)).reactions, {}); // again: no error
  assert.deepEqual(await noticesFor(ann, comment.id), []);

  await reactToComment(ann, comment.id); // your own comment notifies nobody
  assert.deepEqual(await noticesFor(ann, comment.id), []);
  await assert.rejects(reactToComment(ben, "nope"), notFound);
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
  await reactToComment(ben, top.id);

  await assert.rejects(deleteComment(ben, top.id), (e) => e.status === 403);
  assert.equal((await deleteComment(ann, top.id)).kept, true);
  const [placeholder, kept] = await listComments(post.id, ben);
  assert.deepEqual(
    [placeholder.deleted, placeholder.content, placeholder.author, placeholder.reactions],
    [true, "", null, {}]
  );
  assert.equal(kept.content, "reply");
  assert.equal((await prisma.comment.findUnique({ where: { id: top.id } })).content, "");
  assert.equal((await posts.getPost(null, post.id)).counts.comments, 1); // the placeholder doesn't count

  // Nothing more can be done to it.
  await assert.rejects(deleteComment(ann, top.id), notFound);
  await assert.rejects(reactToComment(ben, top.id), notFound);
  await assert.rejects(addComment(ben, post.id, { content: "x", parentId: top.id }), notFound);

  // The last reply takes the empty placeholder with it.
  assert.equal((await deleteComment(ben, reply.id)).kept, false);
  assert.deepEqual(await listComments(post.id), []);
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

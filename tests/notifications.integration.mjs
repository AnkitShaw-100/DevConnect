// Integration tests for Milestone 12: notifications. Follow / like / comment
// generate a notification for the recipient; undoing the action removes it; you
// are never notified of your own action; counts + mark-all-read work. Needs a
// migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// All actors/recipients are throwaway (username prefix "m12_"); deleting the
// users cascades their posts/comments/likes/follows AND their notifications, so
// the seeded demo data stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import * as likes from "../src/server/services/likes.js";
import * as follows from "../src/server/services/follows.js";
import { addComment, deleteComment } from "../src/server/services/comments.js";
import {
  listNotifications,
  countUnread,
  markAllRead,
} from "../src/server/services/notifications.js";

let recipient, actor;

async function makeUser(suffix) {
  return prisma.user.create({
    data: {
      username: `m12_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `M12 ${suffix}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
}

async function cleanup() {
  await prisma.user.deleteMany({ where: { username: { startsWith: "m12_" } } });
}

const countFor = (where) => prisma.notification.count({ where });

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  [recipient, actor] = await Promise.all([makeUser("recipient"), makeUser("actor")]);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

const newPost = (author = recipient, content = "a post #Test") =>
  posts.createPost(author, { content });

test("like notifies the post author once; unlike removes it; self-like notifies nobody", async () => {
  const post = await newPost();
  const where = { recipientId: recipient.id, actorId: actor.id, type: "LIKE", postId: post.id };

  await likes.likePost(actor, post.id);
  assert.equal(await countFor(where), 1);

  // Idempotent: liking again must NOT create a second notification.
  await likes.likePost(actor, post.id);
  assert.equal(await countFor(where), 1);

  // Undo-consistency: unlike removes the notification.
  await likes.unlikePost(actor, post.id);
  assert.equal(await countFor(where), 0);

  // Self-like: the author liking their own post notifies no one.
  await likes.likePost(recipient, post.id);
  assert.equal(await countFor({ recipientId: recipient.id, type: "LIKE", postId: post.id }), 0);
});

test("follow notifies the target once; unfollow removes it", async () => {
  const where = { recipientId: recipient.id, actorId: actor.id, type: "FOLLOW" };

  await follows.followUser(actor, recipient.username);
  assert.equal(await countFor(where), 1);
  await follows.followUser(actor, recipient.username); // idempotent
  assert.equal(await countFor(where), 1);

  await follows.unfollowUser(actor, recipient.username);
  assert.equal(await countFor(where), 0);
});

test("comment notifies the post author; deleting the comment cascades the notification away", async () => {
  const post = await newPost();
  const comment = await addComment(actor, post.id, { content: "nice work" });

  const where = { recipientId: recipient.id, actorId: actor.id, type: "COMMENT", commentId: comment.id };
  assert.equal(await countFor(where), 1);

  // Deleting the comment removes its notification via the DB cascade (no manual
  // removal needed) — an undone comment leaves nothing behind.
  await deleteComment(actor, comment.id);
  assert.equal(await countFor({ commentId: comment.id }), 0);

  // Self-comment notifies no one.
  const own = await addComment(recipient, post.id, { content: "mine" });
  assert.equal(await countFor({ recipientId: recipient.id, commentId: own.id }), 0);
});

test("countUnread, listNotifications ordering, and markAllRead", async () => {
  // Fresh recipient so the count is deterministic (other tests reuse `recipient`).
  const me = await makeUser("counts");
  const p1 = await posts.createPost(me, { content: "post one #x" });
  const p2 = await posts.createPost(me, { content: "post two #y" });

  await follows.followUser(actor, me.username); // FOLLOW
  await likes.likePost(actor, p1.id); // LIKE
  await addComment(actor, p2.id, { content: "hi" }); // COMMENT

  assert.equal(await countUnread(me), 3);

  const list = await listNotifications(me);
  assert.equal(list.length, 3);
  // Newest first.
  const times = list.map((n) => new Date(n.createdAt).getTime());
  assert.deepEqual(times, [...times].sort((a, b) => b - a));
  // LIKE/COMMENT carry a post excerpt; FOLLOW does not.
  assert.ok(list.find((n) => n.type === "FOLLOW").post === null);
  assert.ok(list.find((n) => n.type === "LIKE").post?.excerpt);

  // Seen up to the oldest one: the two newer notifications stay unread.
  assert.equal((await markAllRead(me, { upTo: list[2].createdAt })).updated, 1);
  assert.equal(await countUnread(me), 2);
  await assert.rejects(markAllRead(me, { upTo: "not a date" }), /Invalid time/);

  const res = await markAllRead(me);
  assert.equal(res.updated, 2);
  assert.equal(await countUnread(me), 0);
});

test("deleting a post cascades its notifications", async () => {
  const post = await newPost();
  await likes.likePost(actor, post.id);
  await addComment(actor, post.id, { content: "c" });
  assert.ok((await countFor({ postId: post.id })) >= 2);

  await posts.deletePost(recipient, post.id);
  assert.equal(await countFor({ postId: post.id }), 0);
});

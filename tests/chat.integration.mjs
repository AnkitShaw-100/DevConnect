// Integration tests for Milestone 20: chat — 1:1 DMs, groups, membership
// authorization, unread tracking, DM de-duplication, and cascade on delete.
// Needs a migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
//
// Actors use the username prefix "m20_"; deleting them cascades every
// conversation membership, message and (via membership) conversation they touch.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as chat from "../src/server/services/chat.js";

let alice, bob, carol, mallory;

async function makeUser(suffix) {
  return prisma.user.create({
    data: {
      username: `m20_${suffix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: `M20 ${suffix}`,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
      // Needs a passwordHash to be findable by the user picker (searchUsers).
      passwordHash: "x",
    },
  });
}

// `follower` follows each of `people`; a follow either way lets both start chats.
const follow = (follower, ...people) =>
  prisma.follow.createMany({
    data: people.map((p) => ({ followerId: follower.id, followingId: p.id })),
  });

async function cleanup() {
  // Deleting the users cascades their ConversationMember + Message rows. That
  // can leave a conversation with no members behind (harmless — it never shows
  // in any inbox), so sweep those orphans too to keep the table tidy.
  await prisma.user.deleteMany({ where: { username: { startsWith: "m20_" } } });
  await prisma.conversation.deleteMany({ where: { members: { none: {} } } });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  await cleanup();
  [alice, bob, carol, mallory] = await Promise.all([
    makeUser("alice"),
    makeUser("bob"),
    makeUser("carol"),
    makeUser("mallory"),
  ]);
  await follow(alice, bob, carol);
});

after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("createConversation starts a 1:1 DM and de-dupes repeat DMs", async () => {
  const a = await chat.createConversation(alice, { memberIds: [bob.id] });
  assert.equal(a.isGroup, false);
  assert.equal(a.members.length, 2);
  // Title for a DM is the other person's name (from the viewer's perspective).
  assert.equal(a.title, bob.name);

  // Starting it again (from either side) returns the SAME conversation.
  const again = await chat.createConversation(alice, { memberIds: [bob.id] });
  assert.equal(again.id, a.id);
  const fromBob = await chat.createConversation(bob, { memberIds: [alice.id] });
  assert.equal(fromBob.id, a.id);

  const count = await prisma.conversation.count({
    where: { isGroup: false, members: { every: { userId: { in: [alice.id, bob.id] } } } },
  });
  assert.equal(count, 1);
});

test("sendMessage enforces membership and bumps unread for the other member", async () => {
  const convo = await chat.createConversation(alice, { memberIds: [bob.id] });

  await chat.sendMessage(alice, convo.id, { content: "hey bob" });
  await chat.sendMessage(alice, convo.id, { content: "you there?" });

  // Bob has 2 unread; Alice (the sender) has 0.
  const bobInbox = await chat.listConversations(bob);
  const bobConvo = bobInbox.find((c) => c.id === convo.id);
  assert.equal(bobConvo.unreadCount, 2);
  assert.equal(bobConvo.lastMessage.content, "you there?");

  const aliceInbox = await chat.listConversations(alice);
  assert.equal(aliceInbox.find((c) => c.id === convo.id).unreadCount, 0);

  // A non-member can neither read nor post.
  await assert.rejects(() => chat.listMessages(mallory, convo.id, {}), /not found/i);
  await assert.rejects(() => chat.sendMessage(mallory, convo.id, { content: "x" }), /not found/i);
  await assert.rejects(() => chat.getConversation(mallory, convo.id), /not found/i);
});

test("markRead clears the viewer's unread; listMessages ?after is incremental", async () => {
  const convo = await chat.createConversation(alice, { memberIds: [bob.id] });
  const m1 = await chat.sendMessage(alice, convo.id, { content: "one" });
  await chat.sendMessage(alice, convo.id, { content: "two" });

  // Poll from after m1 returns only the newer message.
  const newer = await chat.listMessages(bob, convo.id, { after: m1.id });
  assert.equal(newer.length, 1);
  assert.equal(newer[0].content, "two");

  await chat.markRead(bob, convo.id);
  const inbox = await chat.listConversations(bob);
  assert.equal(inbox.find((c) => c.id === convo.id).unreadCount, 0);

  // `mine` reflects the reader: Bob did not send these.
  const all = await chat.listMessages(bob, convo.id, {});
  assert.ok(all.every((m) => m.mine === false));
  const allForAlice = await chat.listMessages(alice, convo.id, {});
  assert.ok(allForAlice.every((m) => m.mine === true));
});

test("createConversation makes a group for 2+ recipients and counts unread total", async () => {
  const group = await chat.createConversation(alice, {
    memberIds: [bob.id, carol.id],
    title: "Trio",
  });
  assert.equal(group.isGroup, true);
  assert.equal(group.title, "Trio");
  assert.equal(group.members.length, 3);

  await chat.sendMessage(alice, group.id, { content: "hi all" });

  // Both recipients see 1 unread for this group.
  assert.equal((await chat.unreadConversationCount(bob)) >= 1, true);
  const carolTotal = await chat.unreadConversationCount(carol);
  assert.equal(carolTotal >= 1, true);
  // The sender's own total is unaffected by this group.
  const aliceGroup = (await chat.listConversations(alice)).find((c) => c.id === group.id);
  assert.equal(aliceGroup.unreadCount, 0);
});

test("the Messages badge counts unopened chats, and opening one leaves the others unread", async () => {
  const reader = await makeUser("reader");
  await follow(reader, bob, carol);
  const fromBob = await chat.createConversation(bob, { memberIds: [reader.id] });
  const fromCarol = await chat.createConversation(carol, { memberIds: [reader.id] });
  await chat.sendMessage(bob, fromBob.id, { content: "one" });
  await chat.sendMessage(bob, fromBob.id, { content: "two" });
  await chat.sendMessage(carol, fromCarol.id, { content: "three" });
  assert.equal(await chat.unreadConversationCount(reader), 2); // two chats, three messages

  await chat.markRead(reader, fromBob.id);
  assert.equal(await chat.unreadConversationCount(reader), 1);
  const inbox = await chat.listConversations(reader);
  assert.equal(inbox.find((c) => c.id === fromBob.id).unreadCount, 0);
  assert.equal(inbox.find((c) => c.id === fromCarol.id).unreadCount, 1);
});

test("createConversation rejects an unknown recipient and self-only", async () => {
  await assert.rejects(
    () => chat.createConversation(alice, { memberIds: ["does-not-exist"] }),
    /weren't found/i
  );
  // Only yourself after de-dup → nothing to talk to.
  await assert.rejects(
    () => chat.createConversation(alice, { memberIds: [alice.id] }),
    /at least one/i
  );
});

test("new chats are only with people you follow or who follow you", async () => {
  const notConnected = /only message people you follow or who follow you/i;
  await assert.rejects(() => chat.createConversation(mallory, { memberIds: [bob.id] }), notConnected);
  // One unconnected person is enough to refuse a group.
  await assert.rejects(
    () => chat.createConversation(alice, { memberIds: [bob.id, mallory.id] }),
    notConnected
  );
  assert.equal(await prisma.conversationMember.count({ where: { userId: mallory.id } }), 0);

  // Being followed is enough to start one.
  const [fan, star] = await Promise.all([makeUser("fan"), makeUser("star")]);
  await follow(fan, star);
  const convo = await chat.createConversation(star, { memberIds: [fan.id] });

  // After an unfollow the existing chat still opens and still works.
  await prisma.follow.deleteMany({ where: { followerId: fan.id } });
  assert.equal((await chat.createConversation(fan, { memberIds: [star.id] })).id, convo.id);
  await chat.sendMessage(fan, convo.id, { content: "still here" });
});

test("a 1:1 chat joins the inboxes with its first message, not when it is opened", async () => {
  const [ida, jon] = await Promise.all([makeUser("ida"), makeUser("jon")]);
  await follow(ida, jon);
  const convo = await chat.createConversation(ida, { memberIds: [jon.id] });
  assert.deepEqual(await chat.listConversations(ida), []);
  assert.deepEqual(await chat.listConversations(jon), []);

  await chat.sendMessage(ida, convo.id, { content: "hi" });
  assert.deepEqual((await chat.listConversations(ida)).map((c) => c.id), [convo.id]);
  assert.deepEqual((await chat.listConversations(jon)).map((c) => c.id), [convo.id]);
});

test("searchUsers says who can be messaged", async () => {
  const canMessage = async (viewer, target) =>
    (await chat.searchUsers(viewer, target.username)).find((u) => u.id === target.id).canMessage;
  assert.equal(await canMessage(alice, bob), true); // followed
  assert.equal(await canMessage(bob, alice), true); // a follower
  assert.equal(await canMessage(mallory, bob), false);
});

test("searchUsers finds real users by name/username, excluding the caller", async () => {
  const hits = await chat.searchUsers(alice, "m20_bob");
  assert.ok(hits.some((u) => u.id === bob.id));
  assert.ok(!hits.some((u) => u.id === alice.id)); // never the caller
  assert.ok(hits.every((u) => u.id && u.username)); // picker needs the id
});

test("searchUsers accepts the @username form, any letter case, and full names", async () => {
  for (const query of [`@${bob.username}`, ` @${bob.username} `, bob.username.toUpperCase(), `@${bob.username.toUpperCase()}`]) {
    const hits = await chat.searchUsers(alice, query);
    assert.deepEqual(hits.map((u) => u.id), [bob.id], `query: "${query}"`);
  }
  assert.ok((await chat.searchUsers(alice, bob.name, { limit: 20 })).some((u) => u.id === bob.id));
  // A lone "@" is an unfinished query, not "everyone".
  assert.deepEqual(await chat.searchUsers(alice, "@"), []);
  assert.deepEqual(await chat.searchUsers(alice, "@nobody_has_this_name"), []);
});

test("listFollowedUsers returns only messageable people the caller follows", async () => {
  const viewer = await makeUser("viewer");
  // Followed, but has no password, so can never sign in to read a message.
  const corpus = await makeUser("corpus");
  await prisma.user.update({ where: { id: corpus.id }, data: { passwordHash: null } });
  await prisma.follow.createMany({
    data: [
      { followerId: viewer.id, followingId: carol.id },
      { followerId: viewer.id, followingId: corpus.id },
      { followerId: mallory.id, followingId: viewer.id }, // a follower, not followed
    ],
  });

  const people = await chat.listFollowedUsers(viewer);
  assert.deepEqual(people.map((u) => u.id), [carol.id]);
  assert.ok(!("passwordHash" in people[0]) && !("email" in people[0]));
  assert.deepEqual(await chat.listFollowedUsers(bob), []);

  // Followers show up too, unless already in the "following" list.
  assert.deepEqual((await chat.listFollowers(viewer)).map((u) => u.id), [mallory.id]);
  await prisma.follow.create({ data: { followerId: viewer.id, followingId: mallory.id } });
  assert.deepEqual(await chat.listFollowers(viewer), []);
});

test("listMessages without a position returns the newest page, oldest first", async () => {
  const convo = await chat.createConversation(alice, { memberIds: [bob.id] });
  await prisma.message.deleteMany({ where: { conversationId: convo.id } });
  const start = Date.now() - 60 * 60_000;
  await prisma.message.createMany({
    data: Array.from({ length: 60 }, (_, i) => ({
      conversationId: convo.id,
      senderId: i % 2 ? alice.id : bob.id,
      content: `n${i}`,
      createdAt: new Date(start + i * 1000),
    })),
  });
  const page = await chat.listMessages(alice, convo.id, {});
  assert.deepEqual(page.map((m) => m.content), Array.from({ length: 50 }, (_, i) => `n${i + 10}`));
});

test("people who signed up with Google or GitHub can be found and messaged", async () => {
  const oauth = await makeUser("oauth");
  const corpus = await makeUser("corpus");
  await prisma.user.updateMany({
    where: { id: { in: [oauth.id, corpus.id] } },
    data: { passwordHash: null },
  });
  await prisma.account.create({
    data: { provider: "github", providerAccountId: `m20_${oauth.id}`, userId: oauth.id },
  });
  const viewer = await makeUser("viewer2");
  await follow(viewer, oauth, corpus);

  assert.deepEqual((await chat.listFollowedUsers(viewer)).map((u) => u.id), [oauth.id]);
  assert.deepEqual((await chat.searchUsers(viewer, oauth.username)).map((u) => u.id), [oauth.id]);
  assert.deepEqual(await chat.searchUsers(viewer, corpus.username), []);
  await prisma.follow.deleteMany({ where: { followerId: viewer.id } });
  await follow(oauth, viewer);
  await follow(corpus, viewer);
  assert.deepEqual((await chat.listFollowers(viewer)).map((u) => u.id), [oauth.id]);
});

test("deleting a user cascades their memberships and messages", async () => {
  const convo = await chat.createConversation(alice, { memberIds: [bob.id] });
  await chat.sendMessage(bob, convo.id, { content: "bye" });

  await prisma.user.delete({ where: { id: bob.id } });

  const [members, messages] = await Promise.all([
    prisma.conversationMember.count({ where: { userId: bob.id } }),
    prisma.message.count({ where: { senderId: bob.id } }),
  ]);
  assert.equal(members, 0);
  assert.equal(messages, 0);

  // Re-create bob so `after`/cleanup stays consistent for any later use.
  bob = await makeUser("bob");
});

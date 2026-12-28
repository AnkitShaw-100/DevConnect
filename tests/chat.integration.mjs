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
  // Followed, but has no password, so can never sign in to read a message.
  const corpus = await makeUser("corpus");
  await prisma.user.update({ where: { id: corpus.id }, data: { passwordHash: null } });
  await prisma.follow.createMany({
    data: [
      { followerId: alice.id, followingId: carol.id },
      { followerId: alice.id, followingId: corpus.id },
      { followerId: mallory.id, followingId: alice.id }, // a follower, not followed
    ],
  });

  const people = await chat.listFollowedUsers(alice);
  assert.deepEqual(people.map((u) => u.id), [carol.id]);
  assert.ok(!("passwordHash" in people[0]) && !("email" in people[0]));
  assert.deepEqual(await chat.listFollowedUsers(bob), []);

  // Followers show up too, unless already in the "following" list.
  assert.deepEqual((await chat.listFollowers(alice)).map((u) => u.id), [mallory.id]);
  await prisma.follow.create({ data: { followerId: alice.id, followingId: mallory.id } });
  assert.deepEqual(await chat.listFollowers(alice), []);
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

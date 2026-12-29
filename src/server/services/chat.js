// Chat service (Milestone 20): 1:1 DMs and group conversations, with
// membership-based authorization and unread tracking. Pure async functions over
// Prisma — no Next.js APIs — so they're unit/integration testable and reused by
// both route handlers (polling reads) and server actions (writes).
//
// Authorization model: a user may read or post in a conversation ONLY if they
// are a member (ConversationMember). Every function that touches a conversation
// re-checks membership server-side; nothing is trusted from the client.
import { prisma } from "../../lib/db.js";
import { parse, sendMessageSchema, createConversationSchema } from "../../lib/schemas.js";
import { searchTerm } from "../../lib/validation.js";
import { badRequest, forbidden, notFound } from "../errors.js";
import { serializeConversation, serializeMessage } from "../serialize.js";

const MESSAGE_PAGE = 50;

// Throw unless `userId` is a member of `conversationId`; returns the membership
// (with lastReadAt) so callers can compute unread without a second query.
async function requireMembership(conversationId, userId) {
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { id: true, lastReadAt: true },
  });
  if (!membership) {
    // Don't distinguish "not a member" from "no such conversation" — both are a
    // 404 to a non-member, so membership can't be probed.
    throw notFound("Conversation not found.");
  }
  return membership;
}

// Unread messages per conversation, as a Map (absent = none), in one query:
// messages from others since the user last read each chat.
async function unreadByConversation(userId) {
  const rows = await prisma.$queryRaw`
    SELECT msg."conversationId" AS id, COUNT(*)::int AS unread
    FROM "ConversationMember" me
    JOIN "Message" msg ON msg."conversationId" = me."conversationId"
    WHERE me."userId" = ${userId}
      AND msg."senderId" <> ${userId}
      AND (me."lastReadAt" IS NULL OR msg."createdAt" > me."lastReadAt")
    GROUP BY msg."conversationId"`;
  return new Map(rows.map((row) => [row.id, row.unread]));
}

// Count messages from OTHER people after the viewer's lastReadAt (null = never
// read, so everything from others counts).
function unreadWhere(conversationId, userId, lastReadAt) {
  return {
    conversationId,
    senderId: { not: userId },
    ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
  };
}

// Include that gives serializeConversation its members and last message.
const conversationInclude = {
  members: { include: { user: true } },
  messages: { orderBy: { createdAt: "desc" }, take: 1, include: { sender: true } },
};

// The signed-in user's conversations, most-recent activity first, each with its
// last message and the viewer's unread count. A 1:1 chat nobody has written in
// yet is left out, so just opening someone's chat never shows up in their inbox.
export async function listConversations(user) {
  const [memberships, unread] = await Promise.all([
    prisma.conversationMember.findMany({
      where: {
        userId: user.id,
        conversation: { OR: [{ isGroup: true }, { messages: { some: {} } }] },
      },
      select: { conversation: { include: conversationInclude } },
      orderBy: { conversation: { updatedAt: "desc" } },
    }),
    unreadByConversation(user.id),
  ]);

  return memberships.map(({ conversation }) =>
    serializeConversation(conversation, user.id, { unreadCount: unread.get(conversation.id) ?? 0 })
  );
}

// How many conversations have messages the user hasn't opened — the Messages
// badge. Chats, not messages: each one stays counted until it is opened.
export async function unreadConversationCount(user) {
  return (await unreadByConversation(user.id)).size;
}

// One conversation's header + membership (the viewer must belong to it).
export async function getConversation(user, conversationId) {
  const membership = await requireMembership(conversationId, user.id);
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: conversationInclude,
  });
  if (!conversation) throw notFound("Conversation not found.");
  const unreadCount = await prisma.message.count({
    where: unreadWhere(conversationId, user.id, membership.lastReadAt),
  });
  return serializeConversation(conversation, user.id, { unreadCount });
}

// Messages in a conversation, oldest-first: the newest page, or, for polling, the
// ones after the message whose id is `after`.
export async function listMessages(user, conversationId, { after, limit = MESSAGE_PAGE } = {}) {
  await requireMembership(conversationId, user.id);
  const take = Math.min(Math.max(Number(limit) || MESSAGE_PAGE, 1), 100);

  let afterDate;
  if (after) {
    const cursor = await prisma.message.findUnique({
      where: { id: after },
      select: { conversationId: true, createdAt: true },
    });
    // Ignore a cursor that isn't from this conversation rather than leaking it.
    if (cursor && cursor.conversationId === conversationId) afterDate = cursor.createdAt;
  }

  const messages = await prisma.message.findMany({
    where: { conversationId, ...(afterDate ? { createdAt: { gt: afterDate } } : {}) },
    orderBy: { createdAt: afterDate ? "asc" : "desc" },
    take,
    include: { sender: true },
  });
  if (!afterDate) messages.reverse();
  return messages.map((m) => serializeMessage(m, user.id));
}

// Post a message. Membership is enforced; the conversation's updatedAt is bumped
// (so it rises in every member's inbox) and the sender is marked caught-up.
export async function sendMessage(user, conversationId, input) {
  const data = parse(sendMessageSchema, input);
  await requireMembership(conversationId, user.id);

  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: { conversationId, senderId: user.id, content: data.content },
      include: { sender: true },
    });
    await tx.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: created.createdAt },
    });
    // The sender has, by definition, read up to their own message.
    await tx.conversationMember.update({
      where: { conversationId_userId: { conversationId, userId: user.id } },
      data: { lastReadAt: created.createdAt },
    });
    return created;
  });

  return serializeMessage(message, user.id);
}

// Mark the conversation read up to now for the viewer (clears their unread).
export async function markRead(user, conversationId) {
  await requireMembership(conversationId, user.id);
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId: user.id } },
    data: { lastReadAt: new Date() },
  });
  return { conversationId, unreadCount: 0 };
}

// Which of `ids` the user is connected to: they follow them, or are followed by
// them. Only connected people can be sent a new chat.
async function connectedIds(userId, ids) {
  const follows = await prisma.follow.findMany({
    where: {
      OR: [
        { followerId: userId, followingId: { in: ids } },
        { followingId: userId, followerId: { in: ids } },
      ],
    },
    select: { followerId: true, followingId: true },
  });
  return new Set(follows.map((f) => (f.followerId === userId ? f.followingId : f.followerId)));
}

// Start (or reuse) a conversation. One recipient → a 1:1 DM, deduped so two
// people never accumulate parallel DM threads. Two or more → a group.
export async function createConversation(user, input) {
  const data = parse(createConversationSchema, input);

  // De-dupe recipients and drop the creator if they included themselves.
  const recipientIds = [...new Set(data.memberIds)].filter((memberId) => memberId !== user.id);
  if (recipientIds.length === 0) throw badRequest("Pick at least one other person.");

  // Every recipient must be a real user.
  const found = await prisma.user.findMany({
    where: { id: { in: recipientIds } },
    select: { id: true },
  });
  if (found.length !== recipientIds.length) throw badRequest("One or more people weren't found.");

  const allMemberIds = [user.id, ...recipientIds];
  const isGroup = recipientIds.length > 1;

  // 1:1 DM: reuse an existing two-person conversation between exactly these two.
  if (!isGroup) {
    const existing = await findDirectConversation(user.id, recipientIds[0]);
    if (existing) return getConversation(user, existing);
  }

  // After the reuse above, so an existing chat still opens after an unfollow.
  const connected = await connectedIds(user.id, recipientIds);
  if (connected.size !== recipientIds.length) {
    throw forbidden("You can only message people you follow or who follow you.");
  }

  const conversation = await prisma.conversation.create({
    data: {
      isGroup,
      title: isGroup && data.title ? data.title : null,
      members: { create: allMemberIds.map((userId) => ({ userId })) },
    },
    select: { id: true },
  });
  return getConversation(user, conversation.id);
}

// Find a NON-group conversation whose members are exactly {a, b}. Returns its id
// or null. Used to keep 1:1 DMs unique.
async function findDirectConversation(aId, bId) {
  const candidates = await prisma.conversation.findMany({
    where: {
      isGroup: false,
      AND: [{ members: { some: { userId: aId } } }, { members: { some: { userId: bId } } }],
    },
    select: { id: true, _count: { select: { members: true } } },
  });
  const match = candidates.find((c) => c._count.members === 2);
  return match ? match.id : null;
}

// The fields the people picker needs. Unlike serializeUser this includes the
// opaque id, which createConversation takes.
const pickerSelect = {
  id: true,
  username: true,
  name: true,
  role: true,
  avatarColor: true,
  image: true,
};

// Accounts somebody can sign in to, with a password or with Google / GitHub.
// Imported corpus accounts have neither, so they could never reply.
const canSignIn = { OR: [{ passwordHash: { not: null } }, { accounts: { some: {} } }] };

// The picker's default list: people the caller follows, by name. Like
// searchUsers it skips login-less corpus accounts, which could never reply.
// Followers the caller doesn't follow back are listed separately
// (listFollowers), so a new account with no follows still sees people it knows.
export async function listFollowedUsers(user, { limit = 50 } = {}) {
  const follows = await prisma.follow.findMany({
    where: { followerId: user.id, following: canSignIn },
    select: { following: { select: pickerSelect } },
    orderBy: { following: { name: "asc" } },
    take: Math.min(Math.max(Number(limit) || 50, 1), 100),
  });
  return follows.map((f) => f.following);
}

export async function listFollowers(user, { limit = 50 } = {}) {
  const follows = await prisma.follow.findMany({
    where: {
      followingId: user.id,
      follower: { ...canSignIn, followers: { none: { followerId: user.id } } },
    },
    select: { follower: { select: pickerSelect } },
    orderBy: { follower: { name: "asc" } },
    take: Math.min(Math.max(Number(limit) || 50, 1), 100),
  });
  return follows.map((f) => f.follower);
}

// User picker for starting a conversation: real users matching `query` by
// username or name, excluding the caller. Login-less corpus users
// are excluded so you can only message accounts that can actually read a DM.
// `canMessage` is false for people the caller has no follow link with.
export async function searchUsers(user, query, { limit = 8 } = {}) {
  const q = searchTerm(query);
  if (!q) return [];
  const users = await prisma.user.findMany({
    where: {
      id: { not: user.id },
      AND: canSignIn,
      OR: [
        { username: { contains: q, mode: "insensitive" } },
        { name: { contains: q, mode: "insensitive" } },
      ],
    },
    select: pickerSelect,
    take: Math.min(Math.max(Number(limit) || 8, 1), 20),
    orderBy: { username: "asc" },
  });
  if (users.length === 0) return [];
  const connected = await connectedIds(user.id, users.map((u) => u.id));
  return users.map((u) => ({ ...u, canMessage: connected.has(u.id) }));
}

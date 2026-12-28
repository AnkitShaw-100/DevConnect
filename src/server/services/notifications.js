// Notification service (Milestone 12). In-app notifications for follow / like /
// comment events. The create/remove helpers take a `db` (prisma client or a
// transaction client) so the caller can run them atomically with the action
// that triggered them (see likes.js / follows.js / comments.js). Reads
// (list/count/mark) use the shared prisma client directly.
import { prisma } from "../../lib/db.js";
import { badRequest } from "../errors.js";
import { serializeNotification } from "../serialize.js";

// Create a notification — unless the actor IS the recipient, because you are
// never notified of your own action. Returns the row, or null when skipped.
export async function createNotification(db, { recipientId, actorId, type, postId = null, commentId = null }) {
  if (recipientId === actorId) return null;
  return db.notification.create({
    data: { recipientId, actorId, type, postId, commentId },
  });
}

// Undo-consistency: undoing a like/follow removes the notification it created,
// so a retracted action never leaves a stale "X liked your post" behind.
// (COMMENT notifications are cleared by DB cascade when the comment is deleted.)
export function removeLikeNotification(db, { recipientId, actorId, postId }) {
  return db.notification.deleteMany({
    where: { recipientId, actorId, postId, type: "LIKE" },
  });
}

export function removeFollowNotification(db, { recipientId, actorId }) {
  return db.notification.deleteMany({
    where: { recipientId, actorId, type: "FOLLOW" },
  });
}

// A recipient's notifications, newest first, with the actor and (for
// LIKE/COMMENT) the post for display.
export async function listNotifications(user, { limit = 30, offset = 0 } = {}) {
  const rows = await prisma.notification.findMany({
    where: { recipientId: user.id },
    orderBy: { createdAt: "desc" },
    skip: offset,
    take: limit,
    include: { actor: true, post: { select: { id: true, content: true } } },
  });
  return rows.map(serializeNotification);
}

// How many unread — the number on the navbar bell.
export function countUnread(user) {
  return prisma.notification.count({
    where: { recipientId: user.id, read: false },
  });
}

// Mark this user's unread notifications as read; with `upTo` (an ISO time), only
// those created by then. Returns how many changed.
export async function markAllRead(user, { upTo } = {}) {
  const until = upTo === undefined ? null : new Date(String(upTo));
  if (until && Number.isNaN(until.getTime())) throw badRequest("Invalid time.");
  const { count } = await prisma.notification.updateMany({
    where: { recipientId: user.id, read: false, ...(until ? { createdAt: { lte: until } } : {}) },
    data: { read: true },
  });
  return { updated: count };
}

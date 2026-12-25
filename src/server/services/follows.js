// Follow service: follow / unfollow a developer (self many-to-many). Idempotent.
import { prisma } from "../../lib/db.js";
import { badRequest, notFound } from "../errors.js";
import { createNotification, removeFollowNotification } from "./notifications.js";

async function targetByUsername(username) {
  const user = await prisma.user.findUnique({ where: { username }, select: { id: true } });
  if (!user) throw notFound("Developer not found.");
  return user;
}

async function followState(targetId, viewerId) {
  const [followers, mine] = await Promise.all([
    prisma.follow.count({ where: { followingId: targetId } }),
    prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { followerId: true },
    }),
  ]);
  return { followers, followingByViewer: Boolean(mine) };
}

export async function followUser(user, username) {
  const target = await targetByUsername(username);
  if (target.id === user.id) throw badRequest("You can't follow yourself.");
  // skipDuplicates keeps it idempotent; count > 0 means a NEW follow, so the
  // target is notified exactly once (never on a repeat/retry).
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.follow.createMany({
      data: { followerId: user.id, followingId: target.id },
      skipDuplicates: true,
    });
    if (count > 0) {
      await createNotification(tx, { recipientId: target.id, actorId: user.id, type: "FOLLOW" });
    }
  });
  return followState(target.id, user.id);
}

export async function unfollowUser(user, username) {
  const target = await targetByUsername(username);
  await prisma.$transaction(async (tx) => {
    await tx.follow.deleteMany({ where: { followerId: user.id, followingId: target.id } });
    // Undo-consistency: drop the "started following you" notification too.
    await removeFollowNotification(tx, { recipientId: target.id, actorId: user.id });
  });
  return followState(target.id, user.id);
}

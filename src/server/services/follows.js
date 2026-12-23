// Follow service: follow / unfollow a developer (self many-to-many). Idempotent.
import { prisma } from "../../lib/db.js";
import { badRequest, notFound } from "../errors.js";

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
  await prisma.follow.upsert({
    where: { followerId_followingId: { followerId: user.id, followingId: target.id } },
    update: {},
    create: { followerId: user.id, followingId: target.id },
  });
  return followState(target.id, user.id);
}

export async function unfollowUser(user, username) {
  const target = await targetByUsername(username);
  await prisma.follow.deleteMany({ where: { followerId: user.id, followingId: target.id } });
  return followState(target.id, user.id);
}

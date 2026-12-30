// User service: account registration. Pure async over Prisma + scrypt, so it's
// testable in plain Node and reused by the registerAction server action.
import { prisma } from "../../lib/db.js";
import { registerSchema, updateProfileSchema, interestsSchema, parse } from "../../lib/schemas.js";
import { conflict, notFound } from "../errors.js";
import { hashPassword } from "../../lib/password.js";

// Avatar colours mirror the format in src/data/developers.js: a light tint plus
// a solid dark fill (see the theme notes on why dark is -950, not transparent).
const AVATAR_COLORS = [
  "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
];

// Deterministic colour from the username, so an avatar doesn't change on reload.
export function pickAvatarColor(seed) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export async function registerUser(input) {
  const data = parse(registerSchema, input);
  const email = data.email.toLowerCase();
  const username = data.username.toLowerCase();

  // One lookup covers both unique constraints; report the specific clash.
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
    select: { email: true, username: true },
  });
  if (existing?.email === email) throw conflict("That email is already registered.");
  if (existing) throw conflict("That username is taken.");

  const passwordHash = await hashPassword(data.password);
  return prisma.user.create({
    data: {
      username,
      email,
      passwordHash,
      name: data.name,
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: pickAvatarColor(username),
      skills: [],
    },
    select: { id: true, username: true, name: true, email: true, accountRole: true },
  });
}

// --- Profiles & interest onboarding (Milestone 8) ---------------------------

// Just the two counts the app shell (sidebar profile card) shows for the
// signed-in user. Kept lean on purpose — it runs on every page via /api/me,
// so it avoids getOwnProfile's extra interest/following work.
export async function getShellCounts(userId) {
  const [followers, posts] = await Promise.all([
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.post.count({ where: { authorId: userId } }),
  ]);
  return { followers, posts };
}

// The signed-in user's own profile as a plain view model: identity + editable
// fields, resolved interest labels, and live follower/following/post counts.
// Interests are stored as Tag slugs; we join to Tag so the UI shows labels and
// silently drops any slug whose Tag no longer exists.
export async function getOwnProfile(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound("User not found.");

  const [followers, following, postCount, tags] = await Promise.all([
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
    prisma.post.count({ where: { authorId: userId } }),
    user.interests.length
      ? prisma.tag.findMany({ where: { slug: { in: user.interests } }, select: { slug: true, label: true } })
      : Promise.resolve([]),
  ]);

  // Preserve the user's chosen order; map slug -> label via the fetched tags.
  const labelBySlug = new Map(tags.map((t) => [t.slug, t.label]));
  const interests = user.interests
    .filter((s) => labelBySlug.has(s))
    .map((s) => ({ slug: s, label: labelBySlug.get(s) }));

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
    bio: user.bio,
    location: user.location,
    avatarColor: user.avatarColor,
    image: user.image,
    bannerImage: user.bannerImage,
    joinedAt: user.joinedAt,
    skills: user.skills,
    interests,
    counts: { followers, following, posts: postCount },
  };
}

// Any user's profile as other people see it. Public read (viewer may be null);
// returns null for an unknown username. Selects only public fields: never email,
// passwordHash or the private interest picks.
export async function getPublicProfile(viewer, username) {
  const profile = prisma.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      bio: true,
      location: true,
      avatarColor: true,
      image: true,
      bannerImage: true,
      joinedAt: true,
      skills: true,
      _count: { select: { followers: true, following: true, posts: true } },
    },
  });
  const follow = viewer
    ? prisma.follow.findFirst({
        where: { followerId: viewer.id, following: { username } },
        select: { followerId: true },
      })
    : null;
  const [user, followed] = await Promise.all([profile, follow]);
  if (!user) return null;

  const { id, _count, ...shown } = user;
  return { ...shown, counts: _count, isViewer: viewer?.id === id, followedByViewer: Boolean(followed) };
}

// Update the editable profile fields of the signed-in user. Input is validated
// and trimmed by the schema; only these fields can change here.
export async function updateProfile(userId, input) {
  const data = parse(updateProfileSchema, input);
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      name: data.name,
      role: data.role,
      bio: data.bio,
      location: data.location,
      skills: data.skills,
      // Empty string clears the photo/banner back to null.
      image: data.image ? data.image : null,
      bannerImage: data.bannerImage ? data.bannerImage : null,
    },
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      bio: true,
      location: true,
      skills: true,
      image: true,
      bannerImage: true,
    },
  });
  return user;
}

// Store the user's interests. Each incoming slug must name a real Tag; unknown
// slugs are dropped (never persisted) so the list always resolves to tags the
// recommender understands. Order and de-duplication are preserved.
export async function setInterests(userId, slugs) {
  const { interests } = parse(interestsSchema, { interests: slugs });
  let valid = [];
  if (interests.length) {
    const tags = await prisma.tag.findMany({
      where: { slug: { in: interests } },
      select: { slug: true },
    });
    const known = new Set(tags.map((t) => t.slug));
    const seen = new Set();
    valid = interests.filter((s) => known.has(s) && !seen.has(s) && seen.add(s));
  }
  await prisma.user.update({ where: { id: userId }, data: { interests: valid } });
  return { interests: valid };
}

// All tags as interest options for the onboarding picker, alphabetical by label.
export async function listInterestOptions() {
  return prisma.tag.findMany({ orderBy: { label: "asc" }, select: { slug: true, label: true } });
}

// The user's current interest slugs (for pre-selecting the picker).
export async function getInterestSlugs(userId) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { interests: true } });
  return user?.interests ?? [];
}

// Discovery (Milestone 11): developers the viewer could follow — everyone the
// viewer isn't already following (and not themselves), most-followed first. With
// no viewer (logged out) that is simply everyone.
// Each carries followersCount so the card can show reach.
export async function listSuggestedDevelopers(user, { limit = 12 } = {}) {
  const take = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const users = await prisma.user.findMany({
    where: user ? { id: { not: user.id }, followers: { none: { followerId: user.id } } } : {},
    orderBy: [{ followers: { _count: "desc" } }, { username: "asc" }],
    take,
    select: {
      username: true,
      name: true,
      role: true,
      avatarColor: true,
      image: true,
      bio: true,
      skills: true,
      _count: { select: { followers: true } },
    },
  });
  return users.map((u) => ({
    username: u.username,
    name: u.name,
    role: u.role,
    avatarColor: u.avatarColor,
    image: u.image ?? null,
    bio: u.bio,
    skills: u.skills,
    followersCount: u._count.followers,
  }));
}

// Profiles worth showing to search engines: people who have posted, newest first.
// A sitemap may hold 50,000 addresses.
export async function listProfilesForSitemap({ limit = 5000 } = {}) {
  return prisma.user.findMany({
    where: { posts: { some: {} } },
    orderBy: { joinedAt: "desc" },
    take: limit,
    select: { username: true },
  });
}

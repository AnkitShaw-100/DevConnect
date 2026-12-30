// Integration tests for profiles + interest onboarding (Milestone 8). Needs a
// migrated + seeded database. Run with:
//   npm run db:migrate && npm run db:seed && npm run test:db
// Throwaway users are created and deleted per test, so seeded data stays intact.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db.js";
import * as posts from "../src/server/services/posts.js";
import {
  getOwnProfile,
  getPublicProfile,
  getShellCounts,
  listProfilesForSitemap,
  listSuggestedDevelopers,
  updateProfile,
  setInterests,
  getInterestSlugs,
  listInterestOptions,
} from "../src/server/services/users.js";

let tagSlugs; // real seeded tag slugs

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    throw new Error(`No database. Migrate + seed first.\n${error.message}`);
  }
  const tags = await prisma.tag.findMany({ select: { slug: true }, take: 3 });
  tagSlugs = tags.map((t) => t.slug);
  assert.ok(tagSlugs.length >= 2, "seed should provide at least two tags");
});

after(async () => {
  await prisma.$disconnect();
});

// A throwaway user with the required non-null columns.
async function makeUser(suffix) {
  const username = `m8_${suffix}_${Date.now()}`;
  return prisma.user.create({
    data: {
      username,
      name: "Test User",
      role: "Developer",
      bio: "",
      location: "",
      avatarColor: "bg-sky-100 text-sky-700",
    },
  });
}

test("getOwnProfile returns identity, counts and resolved interests", async () => {
  const me = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
  const profile = await getOwnProfile(me.id);
  assert.equal(profile.username, "jordanlee");
  assert.equal(typeof profile.counts.followers, "number");
  assert.equal(typeof profile.counts.following, "number");
  assert.equal(typeof profile.counts.posts, "number");
  assert.ok(Array.isArray(profile.interests));
  assert.ok(Array.isArray(profile.skills));
});

test("updateProfile persists editable fields (trimmed) and nothing else", async () => {
  const user = await makeUser("update");
  try {
    const result = await updateProfile(user.id, {
      name: "  Renamed Dev  ",
      role: "Backend engineer",
      bio: "  Loves databases.  ",
      location: "Berlin",
      skills: ["Go", " Postgres "],
    });
    assert.equal(result.name, "Renamed Dev");
    assert.equal(result.bio, "Loves databases.");
    assert.deepEqual(result.skills, ["Go", "Postgres"]);

    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(row.role, "Backend engineer");
    assert.equal(row.location, "Berlin");
    // username is immutable here — update never touches it.
    assert.equal(row.username, user.username);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test("updateProfile persists a photo + banner, exposes them, and clears them", async () => {
  const user = await makeUser("media");
  try {
    const image = "https://qgruwgqkbstrkemvgphf.supabase.co/storage/v1/object/public/post-media/a.png";
    const bannerImage = "https://qgruwgqkbstrkemvgphf.supabase.co/storage/v1/object/public/post-media/b.jpg";

    const saved = await updateProfile(user.id, {
      name: "Media User",
      image,
      bannerImage,
    });
    assert.equal(saved.image, image);
    assert.equal(saved.bannerImage, bannerImage);

    // getOwnProfile surfaces them for the profile page / shell islands.
    const profile = await getOwnProfile(user.id);
    assert.equal(profile.image, image);
    assert.equal(profile.bannerImage, bannerImage);

    // Empty strings clear them back to null.
    const cleared = await updateProfile(user.id, { name: "Media User", image: "", bannerImage: "" });
    assert.equal(cleared.image, null);
    assert.equal(cleared.bannerImage, null);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test("updateProfile rejects an unsafe (script-bearing) image URL", async () => {
  const user = await makeUser("mediabad");
  try {
    await assert.rejects(
      () => updateProfile(user.id, { name: "X", image: "javascript:alert(1)" }),
      (err) => err?.status === 400 || /invalid input|unsupported/i.test(err?.message ?? "")
    );
    // Nothing was written.
    const row = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    assert.equal(row.image, null);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test("setInterests keeps only real tag slugs, de-duped and in order", async () => {
  const user = await makeUser("interests");
  try {
    const chosen = [tagSlugs[0], "definitely-not-a-real-tag", tagSlugs[1], tagSlugs[0]];
    const { interests } = await setInterests(user.id, chosen);
    // Unknown slug dropped; duplicate removed; original order kept.
    assert.deepEqual(interests, [tagSlugs[0], tagSlugs[1]]);

    const stored = await getInterestSlugs(user.id);
    assert.deepEqual(stored, [tagSlugs[0], tagSlugs[1]]);

    // getOwnProfile resolves them to {slug,label} in the same order.
    const profile = await getOwnProfile(user.id);
    assert.deepEqual(
      profile.interests.map((i) => i.slug),
      [tagSlugs[0], tagSlugs[1]]
    );
    assert.ok(profile.interests.every((i) => typeof i.label === "string" && i.label.length > 0));

    // Clearing works too.
    const cleared = await setInterests(user.id, []);
    assert.deepEqual(cleared.interests, []);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test("listInterestOptions returns tags alphabetically by label", async () => {
  const options = await listInterestOptions();
  assert.ok(options.length >= 2);
  const labels = options.map((o) => o.label);
  const sorted = [...labels].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(labels, sorted);
});

test("listByAuthor returns a developer's own posts, newest-first", async () => {
  const me = await prisma.user.findUniqueOrThrow({ where: { username: "priyacodes" } });
  const authored = await posts.listByAuthor(me, "priyacodes");
  assert.ok(authored.length >= 1);
  assert.ok(authored.every((p) => p.author.username === "priyacodes"));
  for (let i = 1; i < authored.length; i++) {
    assert.ok(authored[i - 1].createdAt >= authored[i].createdAt, "newest-first order");
  }
});

// Regression: /developers/<username> once knew only the sample developers, so
// every real account showed "Page not found".
test("getPublicProfile serves any registered user, with only public fields", async () => {
  const shown = await makeUser("public");
  const viewer = await makeUser("publicviewer");
  try {
    await prisma.user.update({
      where: { id: shown.id },
      data: { email: `${shown.username}@example.test`, passwordHash: "x", interests: tagSlugs.slice(0, 1) },
    });
    await prisma.post.create({ data: { content: "hello", authorId: shown.id } });
    await prisma.follow.create({ data: { followerId: viewer.id, followingId: shown.id } });

    const seen = await getPublicProfile(viewer, shown.username);
    assert.equal(seen.username, shown.username);
    assert.deepEqual(seen.counts, { followers: 1, following: 0, posts: 1 });
    assert.equal(seen.followedByViewer, true);
    assert.equal(seen.isViewer, false);
    for (const key of ["id", "email", "passwordHash", "interests", "accountRole"]) {
      assert.ok(!(key in seen), `${key} must not be exposed`);
    }

    assert.equal((await getPublicProfile(null, shown.username)).followedByViewer, false);
    assert.equal((await getPublicProfile(shown, shown.username)).isViewer, true);
    assert.equal(await getPublicProfile(viewer, "no_such_user_here"), null);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [shown.id, viewer.id] } } });
  }
});

test("listSuggestedDevelopers never suggests the viewer or people they follow", async () => {
  const me = await prisma.user.findUniqueOrThrow({ where: { username: "jordanlee" } });
  const followed = await prisma.follow.findMany({
    where: { followerId: me.id },
    select: { following: { select: { username: true } } },
  });
  const excluded = new Set(["jordanlee", ...followed.map((f) => f.following.username)]);
  const people = await listSuggestedDevelopers(me, { limit: 50 });
  assert.deepEqual(people.filter((p) => excluded.has(p.username)), []);
});

test("logged out, everyone can be suggested, most followed first, with public fields only", async () => {
  const people = await listSuggestedDevelopers(null, { limit: 50 });
  assert.ok(people.some((p) => p.username === "jordanlee"));
  const followers = people.map((p) => p.followersCount);
  assert.deepEqual(followers, [...followers].sort((a, b) => b - a));
  assert.deepEqual(Object.keys(people[0]).filter((key) => /email|password|interests|^id$/i.test(key)), []);
});

test("the sitemap lists only people who have posted", async () => {
  const quiet = await makeUser("quiet");
  try {
    const names = (await listProfilesForSitemap()).map((p) => p.username);
    assert.ok(names.includes("priyacodes"));
    assert.ok(!names.includes(quiet.username));
  } finally {
    await prisma.user.delete({ where: { id: quiet.id } });
  }
});

// Milestone: app-shell session wiring. getShellCounts feeds /api/me (sidebar
// profile card). Deterministic over a throwaway user + one follower + one post.
test("getShellCounts returns live follower and post counts", async () => {
  const user = await makeUser("shell");
  const follower = await makeUser("shellfollower");
  try {
    let counts = await getShellCounts(user.id);
    assert.deepEqual(counts, { followers: 0, posts: 0 });

    await prisma.post.create({ data: { content: "hello", authorId: user.id } });
    await prisma.follow.create({ data: { followerId: follower.id, followingId: user.id } });

    counts = await getShellCounts(user.id);
    assert.equal(counts.followers, 1);
    assert.equal(counts.posts, 1);
  } finally {
    await prisma.user.deleteMany({ where: { id: { in: [user.id, follower.id] } } });
  }
});

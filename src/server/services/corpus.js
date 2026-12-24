// Corpus ingestion (Milestone 9, dataset Role 1 — "seed content").
//
// Turns a prepared export of tech-subreddit posts into DevConnect data, using
// the roadmap's bridge: a SUBREDDIT becomes a TAG, the post/comment text becomes
// Post.content, and the corpus author becomes a (login-less) User. The heavy
// corpus download + filtering happens offline in Google Colab; this module only
// ingests the small export it produces, so the laptop/app never touch the raw
// dataset.
//
// Pure async over Prisma (no Next.js APIs), so the seed script and the
// integration tests both call it. Idempotent: every write is an upsert keyed by
// a stable id, so re-running an import never duplicates.
import { prisma } from "../../lib/db.js";
import { normalizeRecord } from "../../lib/corpus-normalize.js";
import { pickAvatarColor } from "./users.js";

// The pure normalisers live in ../../lib/corpus-normalize.js (prisma-free, so
// they're unit-testable). This module does the database writes.

// --- Ingestion --------------------------------------------------------------

// Ingest an array of raw corpus records. Returns counts of what was written.
// `client` defaults to the shared prisma client; tests can pass their own.
export async function ingestCorpus(records, { client = prisma } = {}) {
  const normalized = [];
  for (const record of records ?? []) {
    const n = normalizeRecord(record);
    if (n) normalized.push(n);
  }

  const users = new Map(); // username -> record (first wins)
  const tags = new Map(); // slug -> label
  for (const n of normalized) {
    if (!users.has(n.username)) users.set(n.username, n);
    if (!tags.has(n.tagSlug)) tags.set(n.tagSlug, n.tagLabel);
  }

  // Tags: upsert by slug.
  for (const [slug, label] of tags) {
    await client.tag.upsert({ where: { slug }, update: { label }, create: { slug, label } });
  }

  // Users: corpus authors become login-less users (no email/passwordHash, so
  // they can't sign in). Never clobber an existing user — update is a no-op, so
  // a real/seeded account that happens to share a handle is left untouched.
  for (const [username, n] of users) {
    await client.user.upsert({
      where: { username },
      update: {},
      create: {
        username,
        name: n.name,
        role: "Developer",
        bio: "",
        location: "",
        avatarColor: pickAvatarColor(username),
      },
    });
  }

  // Posts: upsert by the deterministic corpus id; (re)connect the subreddit tag.
  for (const n of normalized) {
    const author = await client.user.findUniqueOrThrow({ where: { username: n.username } });
    await client.post.upsert({
      where: { id: n.postId },
      update: {
        content: n.content,
        type: n.type,
        createdAt: n.createdAt,
        authorId: author.id,
        tags: { set: [{ slug: n.tagSlug }] },
      },
      create: {
        id: n.postId,
        content: n.content,
        type: n.type,
        createdAt: n.createdAt,
        authorId: author.id,
        tags: { connect: [{ slug: n.tagSlug }] },
      },
    });
  }

  return { records: records?.length ?? 0, ingested: normalized.length, users: users.size, tags: tags.size };
}

// Pure normalisers for corpus ingestion (Milestone 9, dataset Role 1). No DB
// here — the service src/server/services/corpus.js imports these and does the
// Prisma writes. Keeping them prisma-free means they're testable in plain Node.
import { inferPostType, POST_TYPES } from "./validation.js";

// A subreddit name -> a Tag slug (lowercase) and a display label. Strips a
// leading "r/" and anything but the tag-safe characters.
export function subredditToTag(subreddit) {
  const raw = String(subreddit ?? "").trim().replace(/^\/?r\//i, "");
  const slug = raw.toLowerCase().replace(/[^a-z0-9.+#_-]+/g, "");
  return { slug, label: raw || slug };
}

// A corpus author handle -> a DevConnect username (tag-safe, but '.' is kept so
// handles like "a.dev" survive).
export function authorToUsername(author) {
  return String(author ?? "")
    .trim()
    .toLowerCase()
    .replace(/^\/?u\//i, "")
    .replace(/[^a-z0-9._-]+/g, "")
    .slice(0, 39);
}

// Normalise one raw export record into the fields ingest needs, or null if it
// can't be used (missing text, author, subreddit or id). Untrusted input:
// validated here before anything touches the database.
export function normalizeRecord(record) {
  if (!record || typeof record !== "object") return null;

  const username = authorToUsername(record.author ?? record.username);
  const { slug: tagSlug, label: tagLabel } = subredditToTag(record.subreddit ?? record.tag);

  const title = typeof record.title === "string" ? record.title.trim() : "";
  const body = typeof record.content === "string" ? record.content.trim() : "";
  const content = [title, body].filter(Boolean).join("\n\n").slice(0, 10_000);

  if (!username || !tagSlug || !content) return null;

  const externalId = String(record.externalId ?? record.id ?? "").trim();
  if (!externalId) return null;

  const type = POST_TYPES.includes(record.type) ? record.type : inferPostType(content);

  const createdAt = record.createdAt ? new Date(record.createdAt) : new Date();

  return {
    postId: `corpus-${externalId}`,
    externalId,
    username,
    name: (typeof record.authorName === "string" && record.authorName.trim()) || username,
    tagSlug,
    tagLabel,
    content,
    type,
    createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
  };
}

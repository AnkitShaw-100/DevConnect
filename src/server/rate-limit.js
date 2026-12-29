// Postgres-backed fixed-window rate limiting (Milestone 14).
//
// Why Postgres and not an in-memory Map: on Vercel each request may hit a
// different serverless instance, so a per-instance counter enforces nothing in
// production. A shared counter in the DB we already run is correct across
// instances, free, and needs no extra infra (Redis/Upstash).
//
// This lives at the TRANSPORT layer — route handlers, server actions and the
// auth authorize() call it. Services never do, so the seed and the integration
// tests (which call services directly) are never throttled.
import { prisma } from "../lib/db.js";
import { tooManyRequests } from "./errors.js";
import { logEvent } from "./logger.js";

// Buckets: { bucket, limit, windowMs }. Generous enough for normal use and the
// authenticated e2e flow; tight enough to stop brute force / spam.
export const RL = {
  auth: { bucket: "auth", limit: 10, windowMs: 15 * 60 * 1000 }, // login/register per IP
  write: { bucket: "write", limit: 60, windowMs: 60 * 1000 }, // general mutation per user
  post: { bucket: "post", limit: 15, windowMs: 60 * 1000 }, // create post per user
  comment: { bucket: "comment", limit: 30, windowMs: 60 * 1000 }, // create comment per user
  upload: { bucket: "upload", limit: 30, windowMs: 60 * 1000 }, // media upload per user (M17)
  gif: { bucket: "gif", limit: 60, windowMs: 60 * 1000 }, // GIF search per user (M17)
  message: { bucket: "message", limit: 60, windowMs: 60 * 1000 }, // send chat message per user (M20)
  impression: { bucket: "impression", limit: 60, windowMs: 60 * 1000 }, // batches of posts seen per user (M24)
};

// The caller's IP, from the proxy headers Vercel/Node set. `headers` is a
// Headers instance (request.headers, or the result of next/headers' headers()).
export function ipFromHeaders(headers) {
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return headers.get("x-real-ip") || "unknown";
}

// Atomic fixed-window increment. One upsert: insert a fresh window, or on
// conflict either reset (window expired) or increment (still open). All SET
// expressions see the OLD row, so the reset/increment decision is consistent.
// Returns the post-update { count, windowStart }.
async function bump(key, windowMs) {
  const seconds = windowMs / 1000;
  const rows = await prisma.$queryRaw`
    INSERT INTO "RateLimit" ("key", "windowStart", "count")
    VALUES (${key}, now(), 1)
    ON CONFLICT ("key") DO UPDATE SET
      "windowStart" = CASE
        WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${seconds})
        THEN now() ELSE "RateLimit"."windowStart" END,
      "count" = CASE
        WHEN "RateLimit"."windowStart" < now() - make_interval(secs => ${seconds})
        THEN 1 ELSE "RateLimit"."count" + 1 END
    RETURNING "count", "windowStart";
  `;
  return rows[0];
}

// Enforce a limit for `id` (a stable caller id such as "u:<userId>" or
// "ip:<ip>") in the given bucket. Throws a 429 AppError when over. Fails OPEN:
// if the counter query itself errors we let the request through rather than
// take the whole app down on a transient DB hiccup.
export async function enforce({ bucket, limit, windowMs }, id) {
  const key = `${bucket}:${id}`;
  let row;
  try {
    row = await bump(key, windowMs);
  } catch (error) {
    logEvent("rate_limit_error", { bucket, message: String(error?.message || error) });
    return;
  }
  const count = Number(row.count);
  if (count > limit) {
    const resetAt = new Date(row.windowStart).getTime() + windowMs;
    const retryAfter = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
    logEvent("rate_limited", { bucket, key, count, limit });
    throw tooManyRequests(retryAfter);
  }
}

// Convenience for route handlers: key by the signed-in user when present, else
// by IP. `request` is the Request passed to the handler.
export async function enforceRequest(rule, request, user) {
  const id = user ? `u:${user.id}` : `ip:${ipFromHeaders(request.headers)}`;
  await enforce(rule, id);
}

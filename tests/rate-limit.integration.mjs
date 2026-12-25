// Integration tests for Milestone 14: the Postgres-backed fixed-window rate
// limiter. Exercises the real atomic upsert against the RateLimit table. Needs
// a migrated database. Run with:
//   npm run db:migrate && npm run test:db
//
// All keys use the throwaway bucket prefix "m14_" and are deleted in cleanup,
// so no seeded data is touched.
import "dotenv/config";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { prisma } from "../src/lib/db.js";
import { enforce } from "../src/server/rate-limit.js";

const BUCKET = `m14_${Date.now()}`;

async function cleanup() {
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: `${BUCKET}` } } });
}

before(cleanup);
after(async () => {
  await cleanup();
  await prisma.$disconnect();
});

test("allows requests up to the limit, then throws 429", async () => {
  const rule = { bucket: BUCKET, limit: 3, windowMs: 60_000 };
  const id = `id:${Math.random().toString(36).slice(2)}`;

  // First `limit` calls succeed.
  for (let i = 0; i < 3; i++) {
    await enforce(rule, id); // must not throw
  }

  // The next one is over the limit.
  await assert.rejects(
    () => enforce(rule, id),
    (error) => {
      assert.equal(error.name, "AppError");
      assert.equal(error.status, 429);
      assert.equal(error.code, "rate_limited");
      assert.ok(error.details.retryAfter >= 1, "expected a Retry-After hint");
      return true;
    }
  );
});

test("separate ids have independent counters", async () => {
  const rule = { bucket: BUCKET, limit: 1, windowMs: 60_000 };
  const a = `a:${Math.random().toString(36).slice(2)}`;
  const b = `b:${Math.random().toString(36).slice(2)}`;

  await enforce(rule, a); // a: 1/1 ok
  await assert.rejects(() => enforce(rule, a)); // a over
  await enforce(rule, b); // b still has its own budget
});

test("the window resets once it has expired", async () => {
  // The window must comfortably exceed the DB round-trip latency so the two
  // quick calls below land in the SAME window (a short window would flake:
  // network latency alone could expire it between calls).
  const rule = { bucket: BUCKET, limit: 1, windowMs: 2000 };
  const id = `reset:${Math.random().toString(36).slice(2)}`;

  await enforce(rule, id); // 1/1 ok
  await assert.rejects(() => enforce(rule, id)); // 2nd within window -> 429

  await sleep(2500); // let the 2s window expire
  await enforce(rule, id); // window reset -> allowed again
});

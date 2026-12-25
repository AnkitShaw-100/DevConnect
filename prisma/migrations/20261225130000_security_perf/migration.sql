-- Milestone 14 — Security & performance.
-- Non-destructive: replaces two single-column indexes with composites (index
-- changes lose no row data) and adds the RateLimit counter table.

-- Profile feed: "posts by author, newest first". The composite lets Postgres
-- serve the authorId filter AND the createdAt sort from one index.
DROP INDEX "Post_authorId_idx";
CREATE INDEX "Post_authorId_createdAt_idx" ON "Post"("authorId", "createdAt");

-- A post's comments, oldest-first.
DROP INDEX "Comment_postId_idx";
CREATE INDEX "Comment_postId_createdAt_idx" ON "Comment"("postId", "createdAt");

-- Fixed-window rate-limit counters (one row per bucket+caller key).
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "RateLimit_windowStart_idx" ON "RateLimit"("windowStart");

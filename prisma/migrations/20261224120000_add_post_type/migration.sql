-- Milestone 9: content type on posts. Add a PostType enum + Post.type column.
-- Non-destructive: existing rows default to TEXT.
CREATE TYPE "PostType" AS ENUM ('TEXT', 'CODE', 'SHOWCASE', 'QUESTION');
ALTER TABLE "Post" ADD COLUMN "type" "PostType" NOT NULL DEFAULT 'TEXT';
CREATE INDEX "Post_type_idx" ON "Post"("type");

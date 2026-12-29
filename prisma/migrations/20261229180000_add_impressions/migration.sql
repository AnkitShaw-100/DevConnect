-- Milestone 24: which posts were shown to whom, and opened. Additive only.
-- CreateTable
CREATE TABLE "Impression" (
    "userId" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 1,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openedAt" TIMESTAMP(3),

    CONSTRAINT "Impression_pkey" PRIMARY KEY ("userId","postId")
);

-- CreateIndex
CREATE INDEX "Impression_postId_idx" ON "Impression"("postId");

-- AddForeignKey
ALTER TABLE "Impression" ADD CONSTRAINT "Impression_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Impression" ADD CONSTRAINT "Impression_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Closed to Supabase's public Data API; the app connects as the owner.
ALTER TABLE "Impression" ENABLE ROW LEVEL SECURITY;

// Impressions (Milestone 24): which posts were shown to someone, and opened. The
// feed uses them to move on from what they have seen. One row per person and
// post, private to that person, and gone after KEEP_DAYS.
import { prisma } from "../../lib/db.js";

const SAME_VISIT_MINUTES = 10; // seeing it again within this isn't another view
const KEEP_DAYS = 90;

// `seen`: ids of posts that were on screen; `opened`: id of one whose page was
// opened. Ids of the viewer's own or of missing posts are ignored.
export async function recordImpressions(user, { seen = [], opened = null }) {
  const ids = [...new Set(opened ? [...seen, opened] : seen)];
  if (ids.length === 0) return;
  // Sorted, so that two requests at once lock the rows in the same order.
  await prisma.$executeRaw`
    WITH clock AS (SELECT now() AT TIME ZONE 'UTC' AS at),
    expired AS (
      DELETE FROM "Impression" WHERE "userId" = ${user.id} AND "postId" <> ALL(${ids})
        AND "lastSeenAt" < (SELECT at FROM clock) - make_interval(days => ${KEEP_DAYS}::int)
    )
    INSERT INTO "Impression" ("userId", "postId", "views", "lastSeenAt", "openedAt")
    SELECT ${user.id}, p.id, 1, clock.at, CASE WHEN p.id = ${opened}::text THEN clock.at END
    FROM "Post" p, clock
    WHERE p.id = ANY(${ids}) AND p."authorId" <> ${user.id}
    ORDER BY p.id
    ON CONFLICT ("userId", "postId") DO UPDATE SET
      "views" = "Impression"."views" + CASE
        WHEN "Impression"."lastSeenAt" < EXCLUDED."lastSeenAt" - make_interval(mins => ${SAME_VISIT_MINUTES}::int)
        THEN 1 ELSE 0 END,
      "lastSeenAt" = EXCLUDED."lastSeenAt",
      "openedAt" = coalesce(EXCLUDED."openedAt", "Impression"."openedAt")`;
}

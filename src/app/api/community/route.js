// GET /api/community — what the right rail shows everyone: the topics with the
// most posts, and (for logged-out visitors) the most followed people. It is the
// same for every caller and reads no session, so it may be cached for a minute.
import { connection } from "next/server";
import { handle, json } from "@/server/http";
import { listPopularTopics } from "@/server/services/topics";
import { listSuggestedDevelopers } from "@/server/services/users";

export const GET = handle(async () => {
  await connection();
  const [topics, users] = await Promise.all([
    listPopularTopics({ limit: 5 }),
    listSuggestedDevelopers(null, { limit: 5 }),
  ]);
  return json({ topics, users }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } });
});

// POST /api/impressions — { seen: [postId], opened: postId }: posts that were on
// the signed-in user's screen, sent in batches, or one they opened.
import { handle, readJson } from "@/server/http";
import { getCurrentUser } from "@/server/current-user";
import { RL, enforceRequest } from "@/server/rate-limit";
import { impressionsSchema } from "@/lib/schemas";
import { recordImpressions } from "@/server/services/impressions";

export const POST = handle(async (request) => {
  const user = await getCurrentUser();
  await enforceRequest(RL.impression, request, user);
  await recordImpressions(user, impressionsSchema.parse(await readJson(request)));
  return new Response(null, { status: 204 });
});

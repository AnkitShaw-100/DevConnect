// GET /welcome: where Google and GitHub sign-ins land. Someone who has just
// joined goes on to choose interests, as with email sign-up; others go home.
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/server/current-user";
import { paths } from "@/lib/paths";

const JUST_JOINED_MS = 5 * 60 * 1000;

export async function GET() {
  const user = await getOptionalUser(); // reads the session, so never prerendered
  if (!user) redirect("/login");
  const isNew = user.interests.length === 0 && Date.now() - user.joinedAt.getTime() < JUST_JOINED_MS;
  redirect(isNew ? paths.onboarding : paths.home);
}

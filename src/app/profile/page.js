import { connection } from "next/server";
import { redirect } from "next/navigation";
import { OwnProfile } from "@/components/profile/own-profile";
import { getOptionalUser } from "@/server/current-user";
import { getOwnProfile } from "@/server/services/users";
import * as posts from "@/server/services/posts";

// The signed-in user's own profile.
//
// Signed in  -> real profile from the database (editable, with interests).
// Signed out -> redirect to sign in (Milestone 18: no fake "me" for visitors).
export default async function Page() {
  // Reading the session (cookies + crypto) is request-time work; mark the
  // boundary so Next doesn't try to resolve it while prerendering the shell.
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const [profile, authored] = await Promise.all([
    getOwnProfile(user.id),
    posts.listByAuthor(user, user.username),
  ]);
  return <OwnProfile profile={profile} posts={authored} />;
}

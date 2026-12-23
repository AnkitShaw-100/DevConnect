import { connection } from "next/server";
import { DeveloperProfilePage } from "@/components/pages/developer-profile-page";
import { OwnProfile } from "@/components/profile/own-profile";
import { currentUsername } from "@/data/current-user";
import { getOptionalUser } from "@/server/current-user";
import { getOwnProfile } from "@/server/services/users";
import * as posts from "@/server/services/posts";

// The signed-in user's own profile.
//
// Signed in  -> real profile from the database (editable, with interests).
// Signed out -> the dummy demo profile, unchanged from before auth existed.
// Keeping the logged-out path means the app still previews a full profile
// without a session (and the existing e2e suite, which runs logged out, holds).
export default async function Page() {
  // Reading the session (cookies + crypto) is request-time work; mark the
  // boundary so Next doesn't try to resolve it while prerendering the shell.
  await connection();
  const user = await getOptionalUser();
  if (!user) {
    return <DeveloperProfilePage username={currentUsername} />;
  }

  const [profile, authored] = await Promise.all([
    getOwnProfile(user.id),
    posts.listByAuthor(user, user.username),
  ]);
  return <OwnProfile profile={profile} posts={authored} />;
}

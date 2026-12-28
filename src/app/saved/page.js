import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { DbBookmarks } from "@/components/feed/db/db-bookmarks";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getOptionalUser } from "@/server/current-user";

// The signed-in user's saved posts from the database (Milestone 11). Reached via
// a middleware rewrite from "/bookmarks" when a session is present; also directly
// accessible at /saved. Dynamic — reads the session and the database.
async function SavedContent() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return <DbBookmarks user={user} />;
}

// The boundary lets Next.js show the skeleton at once while the content above
// waits for the session and the database.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SavedContent />
    </Suspense>
  );
}

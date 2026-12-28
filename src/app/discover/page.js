import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { DbExplore } from "@/components/feed/db/db-explore";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getOptionalUser } from "@/server/current-user";

// Live developer discovery for signed-in users (Milestone 11). Reached via a
// middleware rewrite from "/explore" when a session is present; also directly
// accessible at /discover. Dynamic — reads the session and the database.
async function DiscoverContent() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return <DbExplore user={user} />;
}

// The boundary lets Next.js show the skeleton at once while the content above
// waits for the session and the database.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DiscoverContent />
    </Suspense>
  );
}

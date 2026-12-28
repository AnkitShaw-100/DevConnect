import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { DbHome } from "@/components/feed/db/db-home";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { getOptionalUser } from "@/server/current-user";

// The live, personalized home feed for signed-in users (Milestone 11). Reached
// via a middleware rewrite from "/" when a session is present (so the URL stays
// "/"); also directly accessible at /home. Dynamic — it reads the session and
// the database — so logged-out visitors never pay for it (they get the static
// demo home at "/").
async function HomeContent() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return <DbHome user={user} />;
}

// The boundary lets Next.js show the skeleton at once while the content above
// waits for the session and the database.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}

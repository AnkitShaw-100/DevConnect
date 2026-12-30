import { Suspense } from "react";
import { connection } from "next/server";
import { DbExplore } from "@/components/feed/db/db-explore";
import { PageSkeleton } from "@/components/shared/page-skeleton";

export const metadata = {
  title: "Explore",
  description: "Discover developers to follow and trending technologies on DevConnect.",
  alternates: { canonical: "/explore" },
};

async function ExploreContent() {
  await connection();
  return <DbExplore user={null} />;
}

// Public explore. Signed-in users are rewritten to /discover by middleware (see
// src/middleware.js), so this renders for logged-out visitors only.
export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ExploreContent />
    </Suspense>
  );
}

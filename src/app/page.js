import { Suspense } from "react";
import { connection } from "next/server";
import { DbGuestHome } from "@/components/feed/db/db-guest-home";
import { GuestHome } from "@/components/feed/db/guest-home";
import { PostCardSkeleton } from "@/components/feed/post-card-skeleton";
import { JsonLd } from "@/components/shared/json-ld";
import { absoluteUrl, siteName, siteDescription } from "@/lib/site";

async function Feed() {
  await connection(); // the posts are read per request, never at build time
  return <DbGuestHome />;
}

function FeedSkeleton() {
  return (
    <div role="status" aria-label="Loading posts">
      <PostCardSkeleton />
      <PostCardSkeleton />
    </div>
  );
}

// Public home. The frame is prerendered and shows at once; the newest posts
// stream in. Signed-in users are transparently rewritten to /home by middleware
// (see src/middleware.js), so this renders for logged-out visitors only.
export default function Page() {
  // WebSite structured data (Milestone 13) with a SearchAction, so search
  // engines can offer a sitelinks search box into /search. Static data — the
  // page stays prerendered.
  const websiteLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    description: siteDescription,
    url: absoluteUrl("/"),
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/search?q={query}") },
      "query-input": "required name=query",
    },
  };

  return (
    <>
      <JsonLd data={websiteLd} />
      <h1 className="sr-only">Home feed</h1>
      <GuestHome>
        <Suspense fallback={<FeedSkeleton />}>
          <Feed />
        </Suspense>
      </GuestHome>
    </>
  );
}

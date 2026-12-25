import { connection } from "next/server";
import { SearchX } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DbPostCard } from "@/components/feed/db/db-post-card";
import { DbDeveloperCard } from "@/components/feed/db/db-developer-card";
import { getOptionalUser } from "@/server/current-user";
import { search } from "@/server/services/search";

export const metadata = { title: "Search · DevConnect" };

// Search results (Milestone 11). A public read — works signed-out too; the
// follow button only shows when signed in. Query comes from ?q=.
export default async function Page({ searchParams }) {
  await connection();
  const { q = "" } = await searchParams;
  const user = await getOptionalUser();
  const { query, posts, developers } = await search(user, q);

  const nothing = query && posts.length === 0 && developers.length === 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title={query ? `Results for “${query}”` : "Search"}
        description={query ? `${posts.length} posts · ${developers.length} developers` : "Search developers, posts and technologies."}
      />

      {!query && (
        <EmptyState icon={SearchX} title="Type to search" description="Try a technology, a name, or a few words from a post." />
      )}

      {nothing && (
        <EmptyState icon={SearchX} title="No results" description={`Nothing matched “${query}”. Try different words.`} />
      )}

      {developers.length > 0 && (
        <section aria-labelledby="search-developers" className="space-y-3">
          <h2 id="search-developers" className="px-1 font-semibold text-foreground">
            Developers
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {developers.map((developer) => (
              <li key={developer.username}>
                <DbDeveloperCard developer={developer} showFollow={Boolean(user)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {posts.length > 0 && (
        <section aria-labelledby="search-posts" className="space-y-3">
          <h2 id="search-posts" className="px-1 font-semibold text-foreground">
            Posts
          </h2>
          <div className="space-y-4">
            {posts.map((post) => (
              <DbPostCard key={post.id} post={post} viewerUsername={user?.username} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

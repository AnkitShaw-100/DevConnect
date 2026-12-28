import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Hash } from "lucide-react";
import { DbPostCard } from "@/components/feed/db/db-post-card";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { paths } from "@/lib/paths";
import { getOptionalUser } from "@/server/current-user";
import { listTopicPosts } from "@/server/services/topics";

// ?name= may be missing or repeated; it's shown and looked up, so keep it short.
async function topicName(searchParams) {
  const { name } = await searchParams;
  return String([name].flat()[0] ?? "").trim().slice(0, 60);
}

// Thin, effectively endless pages, so they stay out of search engines.
export async function generateMetadata({ searchParams }) {
  const name = await topicName(searchParams);
  return { title: name ? `#${name}` : "Topics", robots: { index: false, follow: true } };
}

// Posts about one topic, opened from Trending technologies or Explore. A public
// read: works signed out too.
export default async function Page({ searchParams }) {
  await connection();
  const name = await topicName(searchParams);
  if (!name) redirect(paths.explore);

  const user = await getOptionalUser();
  const posts = await listTopicPosts(user, name);

  return (
    <div>
      <PageHeader title={`#${name}`} description="Newest posts on this topic." />
      {posts.length === 0 ? (
        <EmptyState
          icon={Hash}
          title="No posts yet"
          description={`Nobody has posted about ${name} yet. Add the hashtag to a post to be the first.`}
        />
      ) : (
        posts.map((post) => <DbPostCard key={post.id} post={post} viewerUsername={user?.username} />)
      )}
    </div>
  );
}

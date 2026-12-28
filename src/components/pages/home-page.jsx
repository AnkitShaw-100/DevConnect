import { PostCard } from "@/components/feed/post-card";
import { getFeedPosts } from "@/lib/developers";

// Logged-out landing (Milestone 18; hero removed on request). No fake signed-in
// user: a live, viewable feed. Every interaction on the feed cards opens the
// sign-up prompt (see InteractionsProvider). Signed-in visitors are rewritten to
// the DB-backed /home by middleware and never see this. The page keeps a single
// screen-reader-only <h1> for accessibility / landmark navigation.
export function HomePage() {
  const posts = getFeedPosts();

  return (
    <section aria-label="Feed" className="space-y-4">
      <h1 className="sr-only">Home feed</h1>
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </section>
  );
}

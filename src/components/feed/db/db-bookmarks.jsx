// The signed-in user's bookmarked posts (Milestone 11). Server component:
// reads from the DB and renders them with the real interactive post card.
import { Bookmark } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DbPostCard } from "./db-post-card";
import { listBookmarkedPosts } from "@/server/services/bookmarks";

export async function DbBookmarks({ user }) {
  const posts = await listBookmarkedPosts(user, { limit: 50 });

  return (
    <div className="space-y-4">
      <PageHeader title="Bookmarks" description="Posts you saved to read later." />
      {posts.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No bookmarks yet"
          description="Tap the bookmark icon on a post to save it here."
        />
      ) : (
        <section aria-label="Bookmarked posts" className="space-y-4">
          {posts.map((post) => (
            <DbPostCard key={post.id} post={post} viewerUsername={user.username} />
          ))}
        </section>
      )}
    </div>
  );
}

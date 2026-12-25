"use client";

// The signed-in home feed (Milestone 11), client-owned so a newly created post
// prepends instantly and "Load more" appends the next page. Initial posts and
// the viewer come from the server page.
import { useState, useTransition } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { DbCreatePost } from "./db-create-post";
import { DbPostCard } from "./db-post-card";
import { loadMoreFeedAction } from "@/app/actions";

export function DbFeedClient({ viewer, initialPosts, initialNextOffset }) {
  const [posts, setPosts] = useState(initialPosts);
  const [nextOffset, setNextOffset] = useState(initialNextOffset);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function onCreated(post) {
    // The composer excludes nothing; a brand-new post belongs at the top.
    setPosts((current) => [post, ...current.filter((p) => p.id !== post.id)]);
  }

  function loadMore() {
    if (nextOffset == null) return;
    setError("");
    startTransition(async () => {
      const res = await loadMoreFeedAction(nextOffset);
      if (res.ok) {
        setPosts((current) => {
          const seen = new Set(current.map((p) => p.id));
          return [...current, ...res.data.posts.filter((p) => !seen.has(p.id))];
        });
        setNextOffset(res.data.nextOffset);
      } else {
        setError(res.error?.message ?? "Could not load more posts.");
      }
    });
  }

  return (
    <>
      <DbCreatePost user={viewer} onCreated={onCreated} />
      <section aria-label="Feed" className="space-y-4">
        {posts.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="Your feed is quiet"
            description="Follow a few developers or pick interests, and posts will show up here. Or write the first one above."
          />
        ) : (
          posts.map((post) => <DbPostCard key={post.id} post={post} viewerUsername={viewer.username} />)
        )}

        {error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {error}
          </p>
        )}
        {nextOffset != null && (
          <div className="flex justify-center">
            <Button variant="outline" className="rounded-full" onClick={loadMore} disabled={pending}>
              {pending ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </section>
    </>
  );
}

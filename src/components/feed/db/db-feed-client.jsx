"use client";

// The signed-in home feed (Milestone 11), client-owned so a newly created post
// prepends instantly and "Load more" appends the next page. Two tabs: "For you"
// (ranked; its first page comes from the server) and "Following" (newest first,
// loaded when opened).
import { useRef, useState, useTransition } from "react";
import { FileText, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PostCardSkeleton } from "@/components/feed/post-card-skeleton";
import { DbCreatePost } from "./db-create-post";
import { DbPostCard } from "./db-post-card";
import { useSeenPosts } from "./impressions";
import { loadMoreFeedAction } from "@/app/actions";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";

const TABS = [
  {
    id: "forYou",
    label: "For you",
    empty: {
      icon: FileText,
      title: "Your feed is quiet",
      description:
        "Follow a few developers or pick interests, and posts will show up here. Or write the first one above.",
    },
  },
  {
    id: "following",
    label: "Following",
    empty: {
      icon: Users,
      title: "Nothing here yet",
      description: "Posts from people you follow show up here, newest first.",
    },
  },
];

export function DbFeedClient({ viewer, initialPosts, initialNextOffset }) {
  const [tab, setTab] = useState("forYou");
  // Per tab: { posts, nextOffset }, or null until it has been opened.
  const [feeds, setFeeds] = useState({
    forYou: { posts: initialPosts, nextOffset: initialNextOffset },
    following: null,
  });
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const request = useRef(0); // only the newest request may change the feed

  const list = useRef(null);

  const feed = feeds[tab];
  useSeenPosts(list, feed?.posts);

  function load(id, offset) {
    const mine = ++request.current;
    setError("");
    const shown = id === "forYou" ? feeds[id].posts.slice(-LIMITS.shownPosts).map((p) => p.id) : [];
    startTransition(async () => {
      const res = await loadMoreFeedAction(offset, id, shown).catch(() => ({ ok: false }));
      if (mine !== request.current) return;
      if (!res.ok) {
        setError(res.error?.message ?? "Could not load posts. Try again.");
        return;
      }
      setFeeds((current) => {
        const before = offset > 0 ? current[id].posts : [];
        const seen = new Set(before.map((p) => p.id));
        const posts = [...before, ...res.data.posts.filter((p) => !seen.has(p.id))];
        return { ...current, [id]: { posts, nextOffset: res.data.nextOffset } };
      });
    });
  }

  function openTab(id) {
    setTab(id);
    setError("");
    // Reloaded on every visit, so newly followed people are included.
    if (id === "following") load(id, 0);
    else request.current += 1;
  }

  function onCreated(post) {
    // Your own new post belongs at the top of "For you".
    setTab("forYou");
    setFeeds((current) => ({
      ...current,
      forYou: {
        ...current.forYou,
        posts: [post, ...current.forYou.posts.filter((p) => p.id !== post.id)],
      },
    }));
  }

  return (
    <>
      <div
        role="group"
        aria-label="Choose a feed"
        className="sticky top-14 z-20 flex border-b border-border bg-background/85 backdrop-blur md:top-0"
      >
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => openTab(id)}
            className={cn(
              "flex h-12 flex-1 justify-center text-sm outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
              tab === id ? "font-bold text-foreground" : "font-medium text-muted-foreground"
            )}
          >
            <span className="relative flex h-full items-center">
              {label}
              {tab === id && (
                <span className="absolute inset-x-0 bottom-0 h-1 rounded-full bg-brand" aria-hidden="true" />
              )}
            </span>
          </button>
        ))}
      </div>

      <DbCreatePost user={viewer} onCreated={onCreated} />

      <section ref={list} aria-label="Feed">
        {feed === null ? (
          !error && (
            <div role="status" aria-label="Loading posts">
              <PostCardSkeleton />
              <PostCardSkeleton />
            </div>
          )
        ) : feed.posts.length === 0 ? (
          <EmptyState {...TABS.find(({ id }) => id === tab).empty} />
        ) : (
          feed.posts.map((post) => (
            <DbPostCard key={post.id} post={post} viewerUsername={viewer.username} />
          ))
        )}

        {error && (
          <p role="alert" className="p-4 text-center text-sm text-destructive">
            {error}
          </p>
        )}
        {feed?.nextOffset != null && (
          <div className="flex justify-center p-4">
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => load(tab, feed.nextOffset)}
              disabled={pending}
            >
              {pending ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </section>
    </>
  );
}

"use client";

import { useLike } from "@/components/providers/interactions-provider";
import { HeartButton } from "@/components/feed/heart-button";
import { formatCount } from "@/lib/format";

// Like state comes from the shared store, so the same post shows the same
// like on every page (feed, Explore, profile, bookmarks).
export function LikeButton({ postId, initialLikes, initialLiked = false }) {
  const { liked, count, toggle } = useLike(postId, initialLiked, initialLikes);

  return (
    <HeartButton
      liked={liked}
      className="h-9 min-w-9"
      onClick={toggle}
      aria-label={liked ? "Unlike post" : "Like post"}
    >
      <span className="tabular-nums">{formatCount(count)}</span>
    </HeartButton>
  );
}

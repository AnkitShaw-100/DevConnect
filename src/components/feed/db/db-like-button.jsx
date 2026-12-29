"use client";

// DB-backed like button (Milestone 11): optimistic toggle, confirmed by the
// server action (which returns the authoritative count + viewer flag).
import { useState, useTransition } from "react";
import { Heart } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { attempt } from "@/lib/attempt";
import { formatCount } from "@/lib/format";
import { likePostAction, unlikePostAction } from "@/app/actions";

export function DbLikeButton({ postId, initialLikes, initialLiked = false }) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialLikes);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const prevLiked = liked;
    const prevCount = count;
    const next = !liked;
    setLiked(next);
    setCount(next ? prevCount + 1 : Math.max(prevCount - 1, 0));
    startTransition(async () => {
      const res = next ? await attempt(likePostAction(postId)) : await attempt(unlikePostAction(postId));
      if (res.ok && res.data) {
        setLiked(res.data.likedByViewer);
        setCount(res.data.likes);
      } else {
        setLiked(prevLiked);
        setCount(prevCount);
      }
    });
  }

  return (
    <ActionButton
      icon={Heart}
      active={liked}
      activeClassName="text-rose-600 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400"
      onClick={toggle}
      disabled={pending}
      aria-pressed={liked}
      aria-label={liked ? "Unlike post" : "Like post"}
    >
      <span className="tabular-nums">{formatCount(count)}</span>
    </ActionButton>
  );
}

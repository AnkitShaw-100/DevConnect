"use client";

// DB-backed like button (Milestone 11): optimistic toggle, confirmed by the
// server action (which returns the authoritative count + viewer flag).
import { useTransition } from "react";
import { Heart } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { attempt } from "@/lib/attempt";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { formatCount } from "@/lib/format";
import { usePostState } from "@/lib/post-sync";
import { likePostAction, unlikePostAction } from "@/app/actions";

export function DbLikeButton({ postId, initialLikes, initialLiked = false, signedIn = true }) {
  const [like, setLike] = usePostState(postId, "like", { liked: initialLiked, count: initialLikes });
  const promptSignup = useSignupPrompt();
  const { liked, count } = like;
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (!signedIn) return promptSignup("like posts");
    const next = !liked;
    setLike({ liked: next, count: next ? count + 1 : Math.max(count - 1, 0) });
    startTransition(async () => {
      const res = next ? await attempt(likePostAction(postId)) : await attempt(unlikePostAction(postId));
      if (res.ok && res.data) {
        setLike({ liked: res.data.likedByViewer, count: res.data.likes });
      } else {
        setLike(like); // as it was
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

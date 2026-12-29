"use client";

// DB-backed like button (Milestone 11), with the other reactions since Milestone
// 22: optimistic, confirmed by the server action (which returns the real counts).
import { useTransition } from "react";
import { Heart } from "lucide-react";
import { ReactionControl, ReactionSummary } from "@/components/feed/reaction-control";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { ActionButton } from "@/components/shared/action-button";
import { attempt } from "@/lib/attempt";
import { formatCount } from "@/lib/format";
import { usePostState } from "@/lib/post-sync";
import { REACTIONS, moveReaction, totalReactions } from "@/lib/reactions";
import { likePostAction, unlikePostAction } from "@/app/actions";

// Your reaction in place of the heart, one component per emoji for ActionButton.
const emojiIcons = Object.fromEntries(
  REACTIONS.map(({ type, emoji }) => [
    type,
    function ReactionEmoji() {
      return (
        <span aria-hidden="true" className="text-base leading-none">
          {emoji}
        </span>
      );
    },
  ])
);

export function DbLikeButton({ postId, initialReactions, initialReaction = null, signedIn = true }) {
  const [state, setState] = usePostState(postId, "reactions", {
    counts: initialReactions,
    mine: initialReaction,
  });
  const promptSignup = useSignupPrompt();
  const [pending, startTransition] = useTransition();
  const { counts, mine } = state;
  const onlyLikes = Object.entries(counts).every(([type, count]) => type === "LIKE" || count === 0);

  function react(type) {
    if (!signedIn) return promptSignup("like posts");
    setState({ counts: moveReaction(counts, mine, type), mine: type });
    startTransition(async () => {
      const res = await attempt(type ? likePostAction(postId, type) : unlikePostAction(postId));
      if (res.ok && res.data) {
        setState({ counts: res.data.reactions, mine: res.data.viewerReaction });
      } else {
        setState(state); // as it was
      }
    });
  }

  return (
    <ReactionControl
      as={ActionButton}
      current={mine}
      subject="post"
      disabled={pending}
      onReact={react}
      icon={mine && mine !== "LIKE" ? emojiIcons[mine] : Heart}
      active={mine !== null}
      activeClassName="text-rose-600 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-400"
    >
      <span className="tabular-nums">{formatCount(totalReactions(counts))}</span>
      {!onlyLikes && <ReactionSummary counts={counts} />}
    </ReactionControl>
  );
}

"use client";

import { useState, useTransition } from "react";
import { Check, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/attempt";
import { followAction, unfollowAction } from "@/app/actions";
import { useViewerAuth } from "@/components/providers/interactions-provider";

/**
 * Follow / unfollow toggle used in the shared app shell (right-sidebar
 * suggestions) and the demo developer surfaces.
 *
 * The shell is shown to signed-in users too (M11 middleware rewrite), so this
 * is session-aware:
 *   signed in  -> a real, optimistic follow via the server action.
 *   logged out -> opens the sign-up prompt (Milestone 18).
 * While following, hovering/focusing shows "Unfollow" so the next click's
 * effect is clear. `onChange(following)` runs once the server has saved it.
 */
export function FollowButton({ username, name, onChange }) {
  const { authenticated, promptSignup } = useViewerAuth();
  const [following, setFollowing] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleClick() {
    if (!authenticated) {
      // `null` (session not resolved yet) is treated as logged out — the
      // prompt is the safe default and /api/me resolves on mount.
      promptSignup("follow developers");
      return;
    }
    const prev = following;
    const next = !following;
    setFollowing(next);
    startTransition(async () => {
      const res = next ? await attempt(followAction(username)) : await attempt(unfollowAction(username));
      if (res.ok && res.data) {
        setFollowing(res.data.followingByViewer);
        onChange?.(res.data.followingByViewer);
      } else setFollowing(prev);
    });
  }

  return (
    <Button
      variant={following ? "secondary" : "brand"}
      size="sm"
      className="group/follow rounded-full"
      aria-pressed={following}
      aria-label={following ? `Unfollow ${name}` : `Follow ${name}`}
      disabled={pending}
      onClick={handleClick}
    >
      {following ? (
        <>
          <Check className="group-hover/follow:hidden group-focus-visible/follow:hidden" />
          <UserMinus className="hidden group-hover/follow:block group-focus-visible/follow:block" />
          <span className="group-hover/follow:hidden group-focus-visible/follow:hidden">Following</span>
          <span className="hidden group-hover/follow:inline group-focus-visible/follow:inline">
            Unfollow
          </span>
        </>
      ) : (
        <>
          <UserPlus />
          Follow
        </>
      )}
    </Button>
  );
}

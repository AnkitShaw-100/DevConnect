"use client";

// DB-backed follow toggle (Milestone 11): optimistic, confirmed by the server
// action. Keyed by username.
import { useState, useTransition } from "react";
import { Check, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { attempt } from "@/lib/attempt";
import { followAction, unfollowAction } from "@/app/actions";

export function DbFollowButton({ username, name, initialFollowing = false }) {
  const [following, setFollowing] = useState(initialFollowing);
  const [pending, startTransition] = useTransition();

  function toggle() {
    const prev = following;
    const next = !following;
    setFollowing(next);
    startTransition(async () => {
      const res = next ? await attempt(followAction(username)) : await attempt(unfollowAction(username));
      if (res.ok && res.data) setFollowing(res.data.followingByViewer);
      else setFollowing(prev);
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
      onClick={toggle}
    >
      {following ? (
        <>
          <Check className="group-hover/follow:hidden group-focus-visible/follow:hidden" />
          <UserMinus className="hidden group-hover/follow:block group-focus-visible/follow:block" />
          <span className="group-hover/follow:hidden group-focus-visible/follow:hidden">Following</span>
          <span className="hidden group-hover/follow:inline group-focus-visible/follow:inline">Unfollow</span>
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

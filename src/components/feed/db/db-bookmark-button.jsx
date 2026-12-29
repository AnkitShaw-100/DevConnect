"use client";

// DB-backed bookmark button (Milestone 11): optimistic toggle confirmed by the
// server action. Bookmarks are private, so there's no count — just the state.
import { useTransition } from "react";
import { Bookmark } from "lucide-react";
import { ActionButton } from "@/components/shared/action-button";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { attempt } from "@/lib/attempt";
import { usePostState } from "@/lib/post-sync";
import { bookmarkPostAction, unbookmarkPostAction } from "@/app/actions";

export function DbBookmarkButton({ postId, initialBookmarked = false, signedIn = true, onChange }) {
  const [bookmarked, setBookmarked] = usePostState(postId, "bookmarked", initialBookmarked);
  const promptSignup = useSignupPrompt();
  const [pending, startTransition] = useTransition();

  function toggle() {
    if (!signedIn) return promptSignup("save posts");
    const prev = bookmarked;
    const next = !bookmarked;
    setBookmarked(next);
    startTransition(async () => {
      const res = next ? await attempt(bookmarkPostAction(postId)) : await attempt(unbookmarkPostAction(postId));
      if (res.ok && res.data) {
        setBookmarked(res.data.bookmarkedByViewer);
        onChange?.(res.data.bookmarkedByViewer);
      } else {
        setBookmarked(prev);
      }
    });
  }

  return (
    <ActionButton
      icon={Bookmark}
      active={bookmarked}
      activeClassName="text-brand-soft-foreground hover:text-brand-soft-foreground"
      onClick={toggle}
      disabled={pending}
      aria-pressed={bookmarked}
      aria-label={bookmarked ? "Remove bookmark" : "Save to bookmarks"}
    />
  );
}

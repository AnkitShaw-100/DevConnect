"use client";

// Interactive footer for a DB-backed post (Milestone 11): like, comment toggle,
// bookmark. Comments are rendered lazily when opened.
import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { CommentPrompt } from "@/components/feed/comment-prompt";
import { ActionButton } from "@/components/shared/action-button";
import { formatCount } from "@/lib/format";
import { DbLikeButton } from "./db-like-button";
import { DbBookmarkButton } from "./db-bookmark-button";
import { DbComments } from "./db-comments";

export function DbPostActions({ post, viewerUsername }) {
  const [open, setOpen] = useState(false);
  const [commentCount] = useState(post.counts.comments);
  const sectionId = `${post.id}-comments`;

  return (
    <>
      <div className="mt-2 flex items-center gap-1 px-2 py-1.5 sm:px-3">
        <DbLikeButton postId={post.id} initialLikes={post.counts.likes} initialLiked={post.likedByViewer} />
        <ActionButton
          icon={MessageCircle}
          active={open}
          activeClassName="text-foreground"
          fillWhenActive={false}
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={open ? sectionId : undefined}
          aria-label={`${open ? "Hide" : "Show"} comments (${commentCount})`}
        >
          <span className="tabular-nums">{formatCount(commentCount)}</span>
        </ActionButton>
        <DbBookmarkButton postId={post.id} initialBookmarked={post.bookmarkedByViewer} />
      </div>
      {open ? (
        <DbComments id={sectionId} postId={post.id} viewerUsername={viewerUsername} />
      ) : (
        <CommentPrompt onOpen={() => setOpen(true)} />
      )}
    </>
  );
}

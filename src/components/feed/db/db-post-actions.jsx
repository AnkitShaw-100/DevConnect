"use client";

// Interactive footer for a DB-backed post (Milestone 11): like, comment toggle,
// bookmark, share. Comments are rendered lazily when opened; on the post's own page
// they come with it (`thread`) and stay open, and the button goes to the box.
import { useRef, useState } from "react";
import { MessageCircle } from "lucide-react";
import { ShareDialog } from "@/components/feed/share-dialog";
import { ActionButton } from "@/components/shared/action-button";
import { formatCount } from "@/lib/format";
import { paths } from "@/lib/paths";
import { usePostState } from "@/lib/post-sync";
import { DbLikeButton } from "./db-like-button";
import { DbBookmarkButton } from "./db-bookmark-button";
import { DbComments } from "./db-comments";

export function DbPostActions({ post, viewerUsername, thread }) {
  const detail = Boolean(thread);
  const [open, setOpen] = useState(detail);
  const [commentCount, setCommentCount] = usePostState(post.id, "comments", post.counts.comments);
  const boxRef = useRef(null);
  const sectionId = `${post.id}-comments`;
  const signedIn = Boolean(viewerUsername);

  return (
    <div className="relative z-10">
      <div className="-ml-2 flex items-center gap-5 py-1">
        <DbLikeButton postId={post.id} initialLikes={post.counts.likes} initialLiked={post.likedByViewer} signedIn={signedIn} />
        <ActionButton
          icon={MessageCircle}
          active={open && !detail}
          activeClassName="text-foreground"
          fillWhenActive={false}
          onClick={() => (detail ? boxRef.current?.focus() : setOpen((v) => !v))}
          aria-expanded={detail ? undefined : open}
          aria-controls={open && !detail ? sectionId : undefined}
          aria-label={detail ? `Write a comment (${commentCount})` : `${open ? "Hide" : "Show"} comments (${commentCount})`}
        >
          <span className="tabular-nums">{formatCount(commentCount)}</span>
        </ActionButton>
        <DbBookmarkButton postId={post.id} initialBookmarked={post.bookmarkedByViewer} signedIn={signedIn} />
        <ShareDialog path={paths.post(post.id)} authorName={post.author.name} />
      </div>
      {open && (
        <DbComments
          id={detail ? undefined : sectionId}
          postId={post.id}
          viewerUsername={viewerUsername}
          initialComments={thread}
          boxRef={boxRef}
          onCount={setCommentCount}
        />
      )}
    </div>
  );
}

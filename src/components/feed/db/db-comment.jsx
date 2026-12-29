"use client";

// One comment, or a reply to one (Milestone 22): like it, and answer it if it is
// someone else's or edit and delete it if it is yours. The list and all saving
// live in DbComments.
import { useRef, useState } from "react";
import Link from "next/link";
import { Ellipsis, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { CommentComposer } from "@/components/feed/comment-composer";
import { CommentRow } from "@/components/feed/comment-row";
import { HeartButton } from "@/components/feed/heart-button";
import { ActionButton } from "@/components/shared/action-button";
import { TimeAgo } from "@/components/shared/time-ago";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatCount } from "@/lib/format";
import { paths } from "@/lib/paths";

const mention = "text-brand-soft-foreground hover:underline focus-visible:underline focus-visible:outline-none";

function CommentMenu({ onEdit, onDelete, disabled }) {
  const editing = useRef(false);
  return (
    <DropdownMenu onOpenChange={(open) => open && (editing.current = false)}>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full text-muted-foreground"
            aria-label="Comment options"
          />
        }
      >
        <Ellipsis />
      </DropdownMenuTrigger>
      {/* After Edit the focus belongs in the box, not back on this button. */}
      <DropdownMenuContent align="end" className="w-44" finalFocus={() => !editing.current}>
        <DropdownMenuItem
          onClick={() => {
            editing.current = true;
            onEdit();
          }}
        >
          <Pencil />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" disabled={disabled} onClick={onDelete}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DbComment({
  comment,
  me,
  viewerUsername,
  pending,
  onLike,
  onReply,
  onEdit,
  onDelete,
  connected = false,
  replyCount = 0,
  className,
  children,
}) {
  const [open, setOpen] = useState(null); // "reply" | "edit"
  const close = () => setOpen(null);
  const { author } = comment;

  if (comment.deleted) {
    return (
      <li id={`comment-${comment.id}`} className={className}>
        <CommentRow connected={connected}>
          <p className="py-2 text-sm text-muted-foreground">This comment was deleted.</p>
        </CommentRow>
        {children}
      </li>
    );
  }

  const own = author.username === viewerUsername;
  const liked = comment.likedByViewer;

  return (
    <li id={`comment-${comment.id}`} className={className}>
      <CommentRow
        author={author}
        time={<TimeAgo date={comment.createdAt} />}
        connected={connected && open !== "reply"}
        menu={own && <CommentMenu disabled={pending} onEdit={() => setOpen("edit")} onDelete={() => onDelete(comment.id)} />}
      >
        {open === "edit" ? (
          <CommentComposer
            label="Edit your comment"
            submitLabel="Save"
            initial={comment.content}
            autoFocus
            onSubmit={(content) => onEdit(comment.id, content)}
            onCancel={close}
          />
        ) : (
          <>
            <p className="text-sm break-words whitespace-pre-line text-foreground">
              {comment.replyTo && (
                <>
                  <Link href={paths.developer(comment.replyTo)} className={mention}>
                    @{comment.replyTo}
                  </Link>{" "}
                </>
              )}
              {comment.content}
            </p>
            <div className="-ml-2 flex items-center gap-5">
              <HeartButton
                liked={liked}
                className="h-9 min-w-9"
                aria-label={`${liked ? "Unlike" : "Like"} ${author.name}'s comment`}
                onClick={() => onLike(comment)}
              >
                {comment.likes > 0 && <span className="tabular-nums">{formatCount(comment.likes)}</span>}
              </HeartButton>
              {!own && (
                <ActionButton
                  icon={MessageCircle}
                  title="Reply"
                  aria-expanded={open === "reply"}
                  aria-label={`Reply to ${author.name}'s comment`}
                  onClick={() => (viewerUsername ? setOpen(open ? null : "reply") : onReply(comment, null))}
                >
                  {replyCount > 0 && <span className="tabular-nums">{formatCount(replyCount)}</span>}
                </ActionButton>
              )}
            </div>
          </>
        )}
      </CommentRow>
      {open === "reply" && (
        <div className="border-y border-border px-4 py-3">
          <p className="mb-1 pl-13 text-sm text-muted-foreground">
            Replying to{" "}
            <Link href={paths.developer(author.username)} className={mention}>
              @{author.username}
            </Link>
          </p>
          <CommentComposer
            label={`Reply to ${author.name}`}
            placeholder="Write your reply"
            submitLabel="Reply"
            user={me}
            autoFocus
            onSubmit={(content) => onReply(comment, content)}
            onCancel={close}
          />
        </div>
      )}
      {children}
    </li>
  );
}

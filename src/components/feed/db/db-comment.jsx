"use client";

// One comment, or a reply to one (Milestone 22): react, reply, delete your own.
// The list and all saving live in DbComments.
import { useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { ReactionControl, ReactionSummary } from "@/components/feed/reaction-control";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { formatCount } from "@/lib/format";
import { paths } from "@/lib/paths";
import { getReaction, totalReactions } from "@/lib/reactions";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";

const smallButton = "h-7 rounded-full px-2 text-xs font-semibold text-muted-foreground";

// `onSubmit(text)` resolves to an error message, or "" once it is saved.
function ReplyForm({ name, onSubmit, onClose }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content || saving) return;
    setSaving(true);
    const problem = await onSubmit(content);
    if (!problem) return onClose();
    setError(problem);
    setSaving(false);
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="mt-1 flex items-start gap-2 border-b border-border pb-1"
    >
      <div className="min-w-0 flex-1">
        <Textarea
          rows={1}
          autoFocus // the viewer just pressed Reply
          value={text}
          maxLength={LIMITS.commentLength}
          onChange={(event) => setText(event.target.value)}
          placeholder={`Reply to ${name}…`}
          aria-label={`Reply to ${name}`}
          className="min-h-8 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-sm shadow-none focus-visible:ring-0 md:text-sm dark:bg-transparent"
        />
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" size="sm" className="rounded-full px-3 font-bold" disabled={saving || !text.trim()}>
        Send
      </Button>
    </form>
  );
}

export function DbComment({ comment, viewerUsername, pending, onReact, onReply, onDelete, small = false, children }) {
  const [replying, setReplying] = useState(false);

  if (comment.deleted) {
    return (
      <li id={`comment-${comment.id}`}>
        <p className="text-sm text-muted-foreground italic">This comment was deleted.</p>
        {children}
      </li>
    );
  }

  const { author } = comment;
  const mine = getReaction(comment.viewerReaction);
  const total = totalReactions(comment.reactions);

  return (
    <li id={`comment-${comment.id}`} className="scroll-mt-32">
      <div className="flex items-start gap-2.5">
        <UserAvatar user={author} className={small ? "size-6" : "size-8"} />
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <Link
              href={paths.developer(author.username)}
              className="font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {author.name}
            </Link>{" "}
            <span className="text-xs text-muted-foreground">
              @{author.username} · <TimeAgo date={comment.createdAt} />
            </span>
          </p>
          <p className="text-sm break-words whitespace-pre-line text-foreground">
            {comment.replyTo && (
              <Link
                href={paths.developer(comment.replyTo)}
                className="text-brand-soft-foreground hover:underline focus-visible:underline focus-visible:outline-none"
              >
                @{comment.replyTo}
              </Link>
            )}
            {comment.replyTo && " "}
            {comment.content}
          </p>
          <div className="-ml-2 flex items-center gap-1">
            <ReactionControl
              as={Button}
              type="button"
              variant="ghost"
              className={cn(smallButton, mine && "text-foreground")}
              current={comment.viewerReaction}
              subject={`${author.name}'s comment`}
              onReact={(type) => onReact(comment, type)}
            >
              {mine ? `${mine.emoji} ${mine.label}` : "Like"}
            </ReactionControl>
            <Button
              type="button"
              variant="ghost"
              className={smallButton}
              aria-expanded={replying}
              aria-label={`Reply to ${author.name}'s comment`}
              onClick={() => (viewerUsername ? setReplying((open) => !open) : onReply(comment, null))}
            >
              Reply
            </Button>
            {total > 0 && (
              <span className="flex items-center gap-1 px-1 text-xs text-muted-foreground">
                <ReactionSummary counts={comment.reactions} />
                <span className="tabular-nums" aria-hidden="true">
                  {formatCount(total)}
                </span>
              </span>
            )}
            {author.username === viewerUsername && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="ml-auto text-muted-foreground"
                aria-label="Delete comment"
                disabled={pending}
                onClick={() => onDelete(comment.id)}
              >
                <Trash2 />
              </Button>
            )}
          </div>
          {replying && (
            <ReplyForm
              name={author.name}
              onSubmit={(content) => onReply(comment, content)}
              onClose={() => setReplying(false)}
            />
          )}
        </div>
      </div>
      {children}
    </li>
  );
}

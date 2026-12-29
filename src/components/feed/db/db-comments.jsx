"use client";

// DB-backed comments (Milestone 11). Lazily fetches the thread from the API
// when opened, adds via the server action, and lets you delete your own.
import { useEffect, useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { attempt } from "@/lib/attempt";
import { fetchMe } from "@/lib/me-client";
import { LIMITS } from "@/lib/validation";
import { addCommentAction, deleteCommentAction } from "@/app/actions";

export function DbComments({ id, postId, viewerUsername }) {
  const [comments, setComments] = useState(null); // null = loading
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [me, setMe] = useState(null); // for the photo beside the box
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    fetch(`/api/posts/${postId}/comments`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Request failed"))))
      .then((data) => active && setComments(Array.isArray(data) ? data : []))
      .catch(() => active && setLoadFailed(true));
    fetchMe().then((data) => active && setMe(data?.user ?? null)).catch(() => {});
    return () => {
      active = false;
    };
  }, [postId]);

  function add(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content) return;
    setError("");
    startTransition(async () => {
      const res = await attempt(addCommentAction(postId, { content }));
      if (res.ok) {
        setComments((c) => [...(c ?? []), res.data]);
        setText("");
      } else {
        setError(res.error?.message ?? "Could not post your comment.");
      }
    });
  }

  function remove(commentId) {
    startTransition(async () => {
      const res = await attempt(deleteCommentAction(commentId));
      if (res.ok) setComments((c) => (c ?? []).filter((x) => x.id !== commentId));
    });
  }

  return (
    <div id={id} className="border-t border-border pb-3">
      {/* Borderless, like the post composer: the caret shows where you type. */}
      <form onSubmit={add} className="flex items-start gap-2.5 border-b border-border py-3">
        {me ? (
          <UserAvatar user={me} className="mt-0.5 size-8" />
        ) : (
          <span className="mt-0.5 size-8 shrink-0 rounded-full bg-muted" aria-hidden="true" />
        )}
        <Textarea
          rows={1}
          autoFocus // the viewer just asked for this thread
          value={text}
          maxLength={LIMITS.commentLength}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a comment…"
          aria-label="Write a comment"
          className="min-h-9 min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-0 text-base shadow-none focus-visible:ring-0 aria-invalid:ring-0 md:text-base dark:bg-transparent py-1.5"
        />
        <Button
          type="submit"
          className="h-9 rounded-full px-4 text-sm font-bold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
          disabled={pending || !text.trim()}
        >
          Comment
        </Button>
      </form>
      {error && (
        <p role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}

      <ul className="mt-3 space-y-3">
        {comments === null && loadFailed ? (
          <li className="text-sm text-muted-foreground">Couldn&apos;t load the comments. Reopen them to try again.</li>
        ) : comments === null ? (
          <li className="text-sm text-muted-foreground">Loading comments…</li>
        ) : comments.length === 0 ? (
          <li className="text-sm text-muted-foreground">No comments yet. Start the conversation.</li>
        ) : (
          comments.map((comment) => (
            <li key={comment.id} className="flex items-start gap-2.5">
              <UserAvatar user={comment.author} className="size-8" />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-semibold text-foreground">{comment.author.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    @{comment.author.username} · <TimeAgo date={comment.createdAt} />
                  </span>
                </p>
                <p className="text-sm break-words whitespace-pre-line text-foreground">{comment.content}</p>
              </div>
              {comment.author.username === viewerUsername && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-muted-foreground"
                  aria-label="Delete comment"
                  disabled={pending}
                  onClick={() => remove(comment.id)}
                >
                  <Trash2 />
                </Button>
              )}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

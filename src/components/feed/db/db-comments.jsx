"use client";

// DB-backed comments (Milestone 11). Lazily fetches the thread from the API
// when opened (on a post's own page it comes with the page instead), adds via the
// server action, and lets you delete your own. `onCount` hears each new total.
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { TimeAgo } from "@/components/shared/time-ago";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { attempt } from "@/lib/attempt";
import { fetchMe } from "@/lib/me-client";
import { paths } from "@/lib/paths";
import { LIMITS } from "@/lib/validation";
import { addCommentAction, deleteCommentAction } from "@/app/actions";

export function DbComments({ id, postId, viewerUsername, initialComments, boxRef, onCount }) {
  const [comments, setComments] = useState(initialComments ?? null); // null = loading
  const promptSignup = useSignupPrompt();
  const preloaded = Boolean(initialComments);
  const [loadFailed, setLoadFailed] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [me, setMe] = useState(null); // for the photo beside the box
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    if (!preloaded) {
      fetch(`/api/posts/${postId}/comments`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Request failed"))))
        .then((data) => active && setComments(Array.isArray(data) ? data : []))
        .catch(() => active && setLoadFailed(true));
    }
    fetchMe().then((data) => active && setMe(data?.user ?? null)).catch(() => {});
    return () => {
      active = false;
    };
  }, [postId, preloaded]);

  function show(next) {
    setComments(next);
    onCount?.(next.length);
  }

  function add(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content) return;
    if (!viewerUsername) return promptSignup("comment");
    setError("");
    startTransition(async () => {
      const res = await attempt(addCommentAction(postId, { content }));
      if (res.ok) {
        if (comments) show([...comments, res.data]);
        else setComments([res.data]);
        setText("");
      } else {
        setError(res.error?.message ?? "Could not post your comment.");
      }
    });
  }

  function remove(commentId) {
    startTransition(async () => {
      const res = await attempt(deleteCommentAction(commentId));
      if (res.ok) show(comments.filter((x) => x.id !== commentId));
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
          ref={boxRef}
          rows={1}
          autoFocus={!preloaded} // the viewer just asked for this thread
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
                  <Link
                    href={paths.developer(comment.author.username)}
                    className="font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
                  >
                    {comment.author.name}
                  </Link>{" "}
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

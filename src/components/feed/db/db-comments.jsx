"use client";

// DB-backed comments (Milestone 11). Lazily fetches the thread from the API
// when opened (on a post's own page it comes with the page instead), adds via the
// server action, and lets you delete your own. Since Milestone 22 with replies and
// reactions; DbComment draws each one. `onCount` hears each new total.
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { attempt } from "@/lib/attempt";
import { fetchMe } from "@/lib/me-client";
import { buildThreads, countComments } from "@/lib/comments";
import { moveReaction } from "@/lib/reactions";
import { LIMITS } from "@/lib/validation";
import {
  addCommentAction,
  deleteCommentAction,
  reactToCommentAction,
  removeCommentReactionAction,
} from "@/app/actions";
import { DbComment } from "./db-comment";

export function DbComments({ id, postId, viewerUsername, initialComments, boxRef, onCount }) {
  const [comments, setComments] = useState(initialComments ?? null); // null = loading
  const latest = useRef(initialComments ?? null); // the same list, for saves under way
  const reactionRequest = useRef(new Map()); // comment id -> its newest one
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
        .then((data) => {
          if (!active) return;
          latest.current = Array.isArray(data) ? data : [];
          setComments(latest.current);
        })
        .catch(() => active && setLoadFailed(true));
    }
    fetchMe().then((data) => active && setMe(data?.user ?? null)).catch(() => {});
    return () => {
      active = false;
    };
  }, [postId, preloaded]);

  // `change` gets the list as it is by then: several things can be saving at once.
  function show(change) {
    const next = change(latest.current ?? []);
    latest.current = next;
    setComments(next);
    onCount?.(countComments(next));
  }
  const patch = (commentId, values) =>
    show((list) => list.map((c) => (c.id === commentId ? { ...c, ...values } : c)));

  // Resolves to an error message, or "" once it is saved.
  async function save(input) {
    const res = await attempt(addCommentAction(postId, input));
    if (!res.ok) return res.error?.message ?? "Could not post your comment.";
    show((list) => [...list, res.data]);
    return "";
  }

  function add(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content) return;
    if (!viewerUsername) return promptSignup("comment");
    setError("");
    startTransition(async () => {
      const problem = await save({ content });
      setError(problem);
      if (!problem) setText("");
    });
  }

  function reply(comment, content) {
    if (!viewerUsername) return promptSignup("reply");
    return save({ content, parentId: comment.id });
  }

  async function react({ id: commentId, reactions, viewerReaction }, type) {
    if (!viewerUsername) return promptSignup("react to comments");
    const mine = Symbol();
    reactionRequest.current.set(commentId, mine);
    patch(commentId, { reactions: moveReaction(reactions, viewerReaction, type), viewerReaction: type });
    const res = await attempt(
      type ? reactToCommentAction(commentId, type) : removeCommentReactionAction(commentId)
    );
    if (reactionRequest.current.get(commentId) !== mine) return; // a newer choice is on its way
    if (res.ok && res.data) {
      patch(commentId, { reactions: res.data.reactions, viewerReaction: res.data.viewerReaction });
    } else {
      patch(commentId, { reactions, viewerReaction });
    }
  }

  function remove(commentId) {
    startTransition(async () => {
      const res = await attempt(deleteCommentAction(commentId));
      if (!res.ok) setError(res.error?.message ?? "Could not delete your comment.");
      else if (res.data.kept) patch(commentId, { deleted: true, content: "", author: null, reactions: {}, viewerReaction: null });
      else show((list) => list.filter((c) => c.id !== commentId));
    });
  }

  const threads = buildThreads(comments ?? []);
  const actions = { viewerUsername, pending, onReact: react, onReply: reply, onDelete: remove };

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
        ) : threads.length === 0 ? (
          <li className="text-sm text-muted-foreground">No comments yet. Start the conversation.</li>
        ) : (
          threads.map((thread) => (
            <DbComment key={thread.id} comment={thread} {...actions}>
              {thread.replies.length > 0 && (
                <ul aria-label="Replies" className="mt-2 ml-4 space-y-2 border-l border-border pl-4">
                  {thread.replies.map((item) => (
                    <DbComment key={item.id} comment={item} small {...actions} />
                  ))}
                </ul>
              )}
            </DbComment>
          ))
        )}
      </ul>
    </div>
  );
}

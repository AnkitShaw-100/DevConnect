"use client";

// DB-backed comments (Milestone 11). Lazily fetches the thread from the API
// when opened (on a post's own page it comes with the page instead), adds via the
// server action, and lets you edit or delete your own. Since Milestone 22 with replies and
// likes; DbComment draws each one. `onCount` hears each new total.
import { useEffect, useRef, useState, useTransition } from "react";
import { CommentComposer } from "@/components/feed/comment-composer";
import { commentsBleed } from "@/components/feed/comment-row";
import { useSignupPrompt } from "@/components/providers/interactions-provider";
import { attempt } from "@/lib/attempt";
import { fetchMe } from "@/lib/me-client";
import { buildThreads, countComments } from "@/lib/comments";
import { cn } from "@/lib/utils";
import {
  addCommentAction,
  deleteCommentAction,
  editCommentAction,
  likeCommentAction,
  unlikeCommentAction,
} from "@/app/actions";
import { DbComment } from "./db-comment";

export function DbComments({ id, postId, viewerUsername, initialComments, boxRef, onCount }) {
  const [comments, setComments] = useState(initialComments ?? null); // null = loading
  const latest = useRef(initialComments ?? null); // the same list, for saves under way
  const likeRequest = useRef(new Map()); // comment id -> its newest one
  const promptSignup = useSignupPrompt();
  const preloaded = Boolean(initialComments);
  const [loadFailed, setLoadFailed] = useState(false);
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

  function add(content) {
    if (!viewerUsername) {
      promptSignup("comment");
      return null; // keep what they wrote
    }
    return save({ content });
  }

  function reply(comment, content) {
    if (!viewerUsername) return promptSignup("reply");
    return save({ content, parentId: comment.id });
  }

  async function toggleLike({ id: commentId, likes, likedByViewer }) {
    if (!viewerUsername) return promptSignup("like comments");
    const mine = Symbol();
    likeRequest.current.set(commentId, mine);
    patch(commentId, { likes: Math.max(likes + (likedByViewer ? -1 : 1), 0), likedByViewer: !likedByViewer });
    const res = await attempt(likedByViewer ? unlikeCommentAction(commentId) : likeCommentAction(commentId));
    if (likeRequest.current.get(commentId) !== mine) return; // a newer choice is on its way
    if (res.ok && res.data) {
      patch(commentId, { likes: res.data.likes, likedByViewer: res.data.likedByViewer });
    } else {
      patch(commentId, { likes, likedByViewer });
    }
  }

  // Like save: resolves to an error message, or "".
  async function edit(commentId, content) {
    const res = await attempt(editCommentAction(commentId, { content }));
    if (!res.ok) return res.error?.message ?? "Could not save your changes.";
    patch(commentId, { content: res.data.content });
    return "";
  }

  function remove(commentId) {
    startTransition(async () => {
      const res = await attempt(deleteCommentAction(commentId));
      if (!res.ok) setError(res.error?.message ?? "Could not delete your comment.");
      else if (res.data.kept) patch(commentId, { deleted: true, content: "", author: null, likes: 0, likedByViewer: false });
      else show((list) => list.filter((c) => c.id !== commentId));
    });
  }

  const threads = buildThreads(comments ?? []);
  const actions = { me, viewerUsername, pending, onLike: toggleLike, onReply: reply, onEdit: edit, onDelete: remove };
  const note = "px-4 py-8 text-center text-sm text-muted-foreground";

  return (
    <section id={id} aria-label="Comments" className={cn(commentsBleed, "mt-1 border-t border-border")}>
      <CommentComposer
        label="Write a comment"
        placeholder="Write a comment"
        submitLabel="Comment"
        user={me}
        autoFocus={!preloaded} // the viewer just asked for this thread
        fieldRef={boxRef}
        onSubmit={add}
        className="border-b border-border px-4 py-3"
      />
      {error && (
        <p role="alert" className="px-4 pt-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {comments === null && loadFailed ? (
        <p className={note}>Couldn&apos;t load the comments. Reopen them to try again.</p>
      ) : comments === null ? (
        <p className={note}>Loading comments…</p>
      ) : threads.length === 0 ? (
        <p className={note}>No comments yet. Start the conversation.</p>
      ) : (
        <ul>
          {threads.map(({ replies, ...comment }) => (
            <DbComment
              key={comment.id}
              comment={comment}
              connected={replies.length > 0}
              replyCount={replies.length}
              className="scroll-mt-32 border-b border-border last:border-b-0"
              {...actions}
            >
              {replies.length > 0 && (
                <ul aria-label="Replies">
                  {replies.map((item, index) => (
                    <DbComment
                      key={item.id}
                      comment={item}
                      connected={index < replies.length - 1}
                      className="scroll-mt-32"
                      {...actions}
                    />
                  ))}
                </ul>
              )}
            </DbComment>
          ))}
        </ul>
      )}
    </section>
  );
}

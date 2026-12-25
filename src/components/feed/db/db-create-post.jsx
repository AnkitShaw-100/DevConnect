"use client";

// DB-backed composer (Milestone 11). Writes a real post via createPostAction
// and reports it back so the feed can prepend it. Includes the Post.type
// selector (Milestone 9). Hashtags in the text become the post's tags.
import { useId, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { LIMITS, POST_TYPES } from "@/lib/validation";
import { createPostAction } from "@/app/actions";

const TYPE_OPTIONS = [
  ["TEXT", "Update"],
  ["CODE", "Code"],
  ["SHOWCASE", "Showcase"],
  ["QUESTION", "Question"],
];

export function DbCreatePost({ user, onCreated }) {
  const [content, setContent] = useState("");
  const [type, setType] = useState("TEXT");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const textareaRef = useRef(null);
  const id = useId();

  const length = content.trim().length;
  const tooLong = length > LIMITS.postLength;
  const canPost = length > 0 && !tooLong && !pending;

  function submit(event) {
    event.preventDefault();
    if (!canPost) return;
    setError("");
    startTransition(async () => {
      const res = await createPostAction({ content, type });
      if (res.ok) {
        onCreated?.(res.data);
        setContent("");
        setType("TEXT");
        textareaRef.current?.focus();
      } else {
        setError(res.error?.message ?? "Could not publish your post.");
      }
    });
  }

  return (
    <Card className="gap-0 px-4 py-3 shadow-xs focus-within:ring-ring sm:px-5">
      <form onSubmit={submit} noValidate aria-label="Create a post">
        <div className="flex items-start gap-3">
          <UserAvatar user={user} className="size-10" />
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-content`} className="sr-only">
              Write a post
            </label>
            <Textarea
              ref={textareaRef}
              id={`${id}-content`}
              rows={1}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setError("");
              }}
              placeholder="What are you building?"
              aria-invalid={tooLong || undefined}
              className="min-h-10 resize-none rounded-none border-0 bg-transparent px-0 py-2 text-lg shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
            <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
              <label htmlFor={`${id}-type`} className="sr-only">
                Post type
              </label>
              <select
                id={`${id}-type`}
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="h-8 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
              >
                {TYPE_OPTIONS.filter(([value]) => POST_TYPES.includes(value)).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="ml-auto flex items-center gap-3">
                <p
                  className={cn(
                    "text-xs tabular-nums text-muted-foreground",
                    !length && "sr-only",
                    tooLong && "text-destructive"
                  )}
                >
                  {length}/{LIMITS.postLength}
                </p>
                <Button type="submit" className="h-9 rounded-full px-5 font-bold" disabled={!canPost}>
                  {pending ? "Posting…" : "Post"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </Card>
  );
}

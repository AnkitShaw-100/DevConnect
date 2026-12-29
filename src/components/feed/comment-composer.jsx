"use client";

// The box for writing a comment, a reply or an edit. One line until you use it;
// then it opens up with the emoji button, a ring that fills as you near the
// limit, and the send button. Ctrl/Cmd + Enter sends.
//
// `onSubmit(text)` returns (or resolves to) "" once saved, an error message, or
// null to leave everything as it is (someone was asked to sign up). `onCancel`
// adds a Cancel button and makes Escape close the box.
import { useRef, useState } from "react";
import { EmojiPicker } from "@/components/feed/emoji-picker";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { insertAtCaret } from "@/lib/insert-text";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";

const NEARLY_FULL = 20; // characters left when the ring starts counting down

function LengthRing({ length }) {
  const left = LIMITS.commentLength - length;
  const nearly = left <= NEARLY_FULL;
  return (
    <span className="relative flex size-7 items-center justify-center">
      <svg viewBox="0 0 24 24" className="size-full -rotate-90" fill="none" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" className="stroke-border" />
        <circle
          cx="12"
          cy="12"
          r="9"
          pathLength="100"
          strokeDasharray={`${(length / LIMITS.commentLength) * 100} 100`}
          className={left <= 0 ? "stroke-destructive" : nearly ? "stroke-amber-500" : "stroke-brand"}
        />
      </svg>
      <span className={nearly ? "absolute text-[10px] text-muted-foreground tabular-nums" : "sr-only"}>
        {left}
        <span className="sr-only"> characters left</span>
      </span>
    </span>
  );
}

export function CommentComposer({
  label,
  placeholder,
  submitLabel,
  user, // whose photo to show; null = still loading, undefined = none
  initial = "",
  autoFocus = false,
  fieldRef,
  onSubmit,
  onCancel,
  className,
}) {
  const ownRef = useRef(null);
  const field = fieldRef ?? ownRef;
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(autoFocus);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const content = text.trim();
    if (!content || saving) return;
    if (onCancel && content === initial) return onCancel(); // nothing changed
    setError("");
    setSaving(true);
    const problem = await onSubmit(content);
    setSaving(false);
    if (problem) setError(problem);
    else if (problem === "") {
      setText("");
      onCancel?.();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form.requestSubmit();
    } else if (event.key === "Escape") onCancel?.();
  }

  return (
    <form onSubmit={submit} className={cn("flex items-start gap-3", className)}>
      {user && <UserAvatar user={user} size="lg" />}
      {user === null && <span className="size-10 shrink-0 rounded-full bg-muted" aria-hidden="true" />}
      <div className={cn("min-w-0 flex-1", !open && "flex items-center gap-3")}>
        <Textarea
          ref={field}
          rows={1}
          autoFocus={autoFocus} // only when the viewer just asked for this box
          value={text}
          maxLength={LIMITS.commentLength}
          onChange={(event) => setText(event.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={label}
          // 16px on phones: iOS zooms the page into any smaller field.
          className="min-h-10 resize-none rounded-none border-0 bg-transparent px-0 py-1.5 text-base leading-7 shadow-none focus-visible:ring-0 md:text-sm md:leading-7 dark:bg-transparent"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className={cn("flex shrink-0 items-center", open && "mt-2")}>
          {open && (
            <span className="-ml-2">
              <EmojiPicker onPick={(emoji) => setText(insertAtCaret(field.current, emoji))} />
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            {open && text.length > 0 && <LengthRing length={text.length} />}
            {onCancel && (
              <Button type="button" variant="ghost" className="h-9 rounded-full px-4 font-bold" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              className="h-9 rounded-full px-4 text-sm font-bold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
              disabled={saving || !text.trim()}
            >
              {submitLabel}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

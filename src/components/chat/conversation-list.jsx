"use client";

// The inbox (Milestone 20). Each row shows who it's with, a last-message
// preview, when it was, and an unread badge. Presentational — selection and
// data come from ChatApp.
import { ConversationAvatar } from "./conversation-avatar";
import { cn } from "@/lib/utils";
import { formatTimeAgo } from "@/lib/format";

export function ConversationList({ conversations, selectedId, onSelect }) {
  return (
    <ul aria-label="Conversations" className="space-y-1">
      {conversations.map((c) => {
        const unread = c.unreadCount > 0;
        const preview = c.lastMessage
          ? `${c.lastMessage.mine ? "You: " : ""}${c.lastMessage.content}`
          : "No messages yet";
        return (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onSelect(c.id)}
              aria-current={c.id === selectedId || undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring",
                c.id === selectedId && "bg-muted hover:bg-muted"
              )}
            >
              <ConversationAvatar conversation={c} className="size-11" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-sm text-foreground",
                      unread ? "font-bold" : "font-medium"
                    )}
                  >
                    {c.title}
                  </span>
                  {c.lastMessage && (
                    // Relative to the clock, so the server's text may be a minute old.
                    <time
                      dateTime={c.lastMessage.createdAt}
                      suppressHydrationWarning
                      className="shrink-0 text-[11px] text-muted-foreground"
                    >
                      {formatTimeAgo(c.lastMessage.createdAt)}
                    </time>
                  )}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-xs",
                      unread ? "font-medium text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {preview}
                  </span>
                  {unread && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 text-[10px] font-semibold text-brand-foreground">
                      {c.unreadCount > 9 ? "9+" : c.unreadCount}
                      <span className="sr-only"> unread</span>
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

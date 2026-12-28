"use client";

// Left pane of the messages page (Milestone 20): the inbox. Each row shows the
// conversation title, a last-message preview, relative time, and an unread
// badge. Presentational — selection and data come from ChatApp.
import { Users } from "lucide-react";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";

function Avatar({ conversation }) {
  if (conversation.isGroup || !conversation.others[0]) {
    return (
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
        <Users className="size-5" />
      </span>
    );
  }
  return <UserAvatar user={conversation.others[0]} className="size-10 shrink-0" />;
}

export function ConversationList({ conversations, selectedId, onSelect }) {
  if (conversations.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-sm text-muted-foreground">
        No conversations yet. Start one with “New message”.
      </p>
    );
  }
  return (
    <ul>
      {conversations.map((c) => {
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
                "flex w-full items-center gap-3 border-b border-border px-4 py-3 text-left hover:bg-muted/60",
                c.id === selectedId && "bg-muted"
              )}
            >
              <Avatar conversation={c} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-sm text-foreground",
                      c.unreadCount > 0 ? "font-bold" : "font-medium"
                    )}
                  >
                    {c.title}
                  </span>
                  {c.lastMessage && (
                    <time
                      dateTime={c.lastMessage.createdAt}
                      className="shrink-0 text-[11px] text-muted-foreground"
                    >
                      {formatDate(c.lastMessage.createdAt)}
                    </time>
                  )}
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "truncate text-xs",
                      c.unreadCount > 0 ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {preview}
                  </span>
                  {c.unreadCount > 0 && (
                    <span className="flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-[10px] font-semibold text-brand-foreground">
                      {c.unreadCount > 9 ? "9+" : c.unreadCount}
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

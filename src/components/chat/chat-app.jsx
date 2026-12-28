"use client";

// Messages page shell (Milestone 20). Two panes on desktop (conversation list +
// open thread); on mobile one pane at a time (list, or thread with a back
// button). The inbox is refreshed by polling /api/conversations; the open
// thread polls its own messages (MessageThread). Starts from server-rendered
// conversations so there's no empty flash.
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquare } from "lucide-react";
import { ConversationList } from "./conversation-list";
import { MessageThread } from "./message-thread";
import { NewMessageDialog } from "./new-message-dialog";

const LIST_POLL_MS = 6000;

export function ChatApp({ initialConversations }) {
  const [conversations, setConversations] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refreshList = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (mounted.current) setConversations(data.conversations ?? []);
    } catch {
      /* transient; next poll retries */
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(refreshList, LIST_POLL_MS);
    const onFocus = () => refreshList();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshList]);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  function handleCreated(conversation) {
    setConversations((current) =>
      current.some((c) => c.id === conversation.id) ? current : [conversation, ...current]
    );
    setSelectedId(conversation.id);
    refreshList();
  }

  return (
    <div className="flex h-[calc(100dvh-7rem)] overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {/* Left: conversation list. Hidden on mobile when a thread is open. */}
      <div
        className={`${selected ? "hidden md:flex" : "flex"} w-full flex-col md:w-80 md:shrink-0 md:border-r md:border-border`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <h1 className="font-semibold text-foreground">Messages</h1>
          <NewMessageDialog onCreated={handleCreated} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <ConversationList
            conversations={conversations}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        </div>
      </div>

      {/* Right: open thread, or an empty state on desktop. */}
      <div className={`${selected ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
        {selected ? (
          <MessageThread
            key={selected.id}
            conversation={selected}
            onBack={() => setSelectedId(null)}
            onActivity={refreshList}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
            <MessageSquare className="size-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Select a conversation or start a new one.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

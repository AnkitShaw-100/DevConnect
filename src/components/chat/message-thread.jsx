"use client";

// One conversation's message thread (Milestone 20). Polls for new messages
// (incremental, via ?after=<lastId>) while open, marks the conversation read,
// and sends messages optimistically. Reads are plain fetches; the send is a
// server action. Polling is the transport (no websockets), consistent with the
// notification bell.
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, Loader2, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";
import { formatDate } from "@/lib/format";
import { sendMessageAction, markConversationReadAction } from "@/app/actions";

const POLL_MS = 3000;

export function MessageThread({ conversation, onBack, onActivity }) {
  const conversationId = conversation.id;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const scrollRef = useRef(null);
  const lastIdRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // Fetch newer messages only (after the last id we hold). `reset` reloads the
  // whole thread when the open conversation changes.
  const poll = useCallback(
    async (reset = false) => {
      const after = reset ? "" : lastIdRef.current;
      const qs = after ? `?after=${encodeURIComponent(after)}` : "";
      try {
        const res = await fetch(`/api/conversations/${conversationId}/messages${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        const incoming = data.messages ?? [];
        if (reset) {
          setMessages(incoming);
        } else if (incoming.length > 0) {
          setMessages((current) => {
            const have = new Set(current.map((m) => m.id));
            const merged = [...current];
            for (const m of incoming) if (!have.has(m.id)) merged.push(m);
            return merged;
          });
        }
        if (incoming.length > 0) lastIdRef.current = incoming[incoming.length - 1].id;
      } finally {
        if (reset) setLoading(false);
      }
    },
    [conversationId]
  );

  // ChatApp remounts this (key={conversation.id}) per conversation, so initial
  // state (loading=true, no messages) is already correct — just load + poll.
  useEffect(() => {
    poll(true);
    const timer = setInterval(() => poll(false), POLL_MS);
    const onFocus = () => poll(false);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [poll]);

  // Keep pinned to the newest message as the thread grows.
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Mark read when the thread opens and whenever new messages arrive while open.
  useEffect(() => {
    if (loading) return;
    markConversationReadAction(conversationId).then(() => onActivity?.());
  }, [conversationId, loading, messages.length, onActivity]);

  function send(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || pending) return;
    setError("");
    setDraft("");
    startTransition(async () => {
      const res = await sendMessageAction(conversationId, { content });
      if (res.ok && res.data) {
        setMessages((current) =>
          current.some((m) => m.id === res.data.id) ? current : [...current, res.data]
        );
        lastIdRef.current = res.data.id;
        onActivity?.();
      } else {
        setDraft(content); // restore so the text isn't lost
        setError(res.error?.message ?? "Couldn't send your message.");
      }
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-full md:hidden"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        {!conversation.isGroup && conversation.others[0] && (
          <UserAvatar user={conversation.others[0]} className="size-9" />
        )}
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{conversation.title}</p>
          {conversation.isGroup && (
            <p className="truncate text-xs text-muted-foreground">
              {conversation.members.length} members
            </p>
          )}
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {loading ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No messages yet. Say hello.
          </p>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[75%] rounded-2xl px-3 py-2 text-sm",
                  m.mine
                    ? "bg-brand text-brand-foreground"
                    : "bg-muted text-foreground"
                )}
              >
                {conversation.isGroup && !m.mine && (
                  <p className="mb-0.5 text-xs font-semibold opacity-80">{m.author.name}</p>
                )}
                <p className="break-words whitespace-pre-line">{m.content}</p>
                <p
                  className={cn(
                    "mt-1 text-[10px]",
                    m.mine ? "text-brand-foreground/70" : "text-muted-foreground"
                  )}
                >
                  <time dateTime={m.createdAt}>{formatDate(m.createdAt)}</time>
                </p>
              </div>
            </div>
          ))
        )}
      </div>

      <form onSubmit={send} className="border-t border-border p-3">
        {error && (
          <p role="alert" className="mb-2 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor={`msg-${conversationId}`} className="sr-only">
            Message
          </label>
          <Textarea
            id={`msg-${conversationId}`}
            rows={1}
            value={draft}
            maxLength={LIMITS.messageLength}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(e);
              }
            }}
            placeholder="Write a message…"
            className="max-h-32 min-h-10 resize-none"
          />
          <Button
            type="submit"
            size="icon"
            className="rounded-full"
            disabled={!draft.trim() || pending}
            aria-label="Send message"
          >
            {pending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
          </Button>
        </div>
      </form>
    </div>
  );
}

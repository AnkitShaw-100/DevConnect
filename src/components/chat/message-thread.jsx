"use client";

// One conversation's message thread (Milestone 20). Polls for new messages
// (incremental, via ?after=<message id>) while open, marks the conversation read,
// and sends messages optimistically. Reads are plain fetches; the send is a
// server action. Polling is the transport (no websockets), consistent with the
// notification bell.
import { Fragment, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmojiPicker } from "@/components/feed/emoji-picker";
import { UserAvatar } from "@/components/shared/user-avatar";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utils";
import { LIMITS } from "@/lib/validation";
import { formatDay, formatTime } from "@/lib/format";
import { paths } from "@/lib/paths";
import { announceRead } from "@/lib/unread-client";
import { sendMessageAction, markConversationReadAction } from "@/app/actions";
import { ConversationAvatar } from "./conversation-avatar";

const POLL_MS = 3000;
const RUN_GAP_MS = 5 * 60_000;
// Each poll looks this far behind the newest message it has seen, because two
// people sending at once can be saved slightly out of order.
const OVERLAP_MS = 15_000;
const PAGE_SIZE = 50; // what the API returns at most

// Adds messages we don't have yet, keeping the thread in time order.
function mergeMessages(current, incoming) {
  const have = new Set(current.map((m) => m.id));
  const fresh = incoming.filter((m) => !have.has(m.id));
  if (fresh.length === 0) return current;
  return [...current, ...fresh].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

// Where the next poll starts: the last message fetched that is safely old. Only
// ever from messages the server listed. Starting from one we just sent would skip
// anything the other person wrote moments before it.
function nextCursor(listed) {
  if (listed.length === 0) return null;
  const newest = listed[listed.length - 1];
  const limit = new Date(newest.createdAt) - OVERLAP_MS;
  const settled = listed.findLast((m) => new Date(m.createdAt) <= limit);
  if (settled) return settled.id;
  // A full page of very recent messages: move on, or the next poll repeats it.
  return listed.length >= PAGE_SIZE ? newest.id : null;
}

// Messages from one person within a few minutes read as one block: the name
// shows on the first, the photo and time on the last.
function sameRun(a, b) {
  return (
    Boolean(a && b) &&
    a.author.username === b.author.username &&
    new Date(b.createdAt) - new Date(a.createdAt) < RUN_GAP_MS &&
    formatDay(a.createdAt) === formatDay(b.createdAt)
  );
}

function MessageList({ messages, isGroup }) {
  return messages.map((m, i) => {
    const previous = messages[i - 1];
    const day = formatDay(m.createdAt);
    const newDay = !previous || formatDay(previous.createdAt) !== day;
    const first = !sameRun(previous, m);
    const last = !sameRun(m, messages[i + 1]);
    return (
      <Fragment key={m.id}>
        {newDay && (
          <p className="py-3 text-center text-xs font-medium text-muted-foreground">{day}</p>
        )}
        <div
          className={cn(
            "flex items-end gap-2",
            m.mine ? "justify-end" : "justify-start",
            first && !newDay ? "mt-4" : "mt-1"
          )}
        >
          {!m.mine && (
            <span className="w-8 shrink-0">
              {last && <UserAvatar user={m.author} className="size-8" />}
            </span>
          )}
          <div
            className={cn(
              "max-w-[75%] rounded-2xl px-4 py-2 text-sm lg:max-w-[65%]",
              m.mine ? "bg-brand text-brand-foreground" : "bg-muted text-foreground",
              last && (m.mine ? "rounded-br-md" : "rounded-bl-md")
            )}
          >
            {isGroup && !m.mine && first && (
              <p className="mb-0.5 text-xs font-semibold text-brand-soft-foreground">
                {m.author.name}
              </p>
            )}
            <p className="break-words whitespace-pre-line">{m.content}</p>
          </div>
        </div>
        {last && (
          <p
            className={cn(
              "mt-1 text-[11px] text-muted-foreground",
              m.mine ? "text-right" : "pl-10"
            )}
          >
            <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
          </p>
        )}
      </Fragment>
    );
  });
}

function ThreadTitle({ conversation }) {
  const [other] = conversation.others;
  const isPerson = !conversation.isGroup && other;
  const content = (
    <>
      <ConversationAvatar conversation={conversation} className="size-10" />
      <span className="min-w-0">
        <span className="block truncate font-semibold text-foreground group-hover/title:underline">
          {conversation.title}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {isPerson ? `@${other.username}` : `${conversation.members.length} members`}
        </span>
      </span>
    </>
  );
  if (!isPerson) return <div className="flex min-w-0 items-center gap-3">{content}</div>;
  return (
    <Link
      href={paths.developer(other.username)}
      className="group/title flex min-w-0 items-center gap-3 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring"
    >
      {content}
    </Link>
  );
}

export function MessageThread({ conversation, onBack, onActivity }) {
  const conversationId = conversation.id;
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false); // the last poll failed
  const [pending, startTransition] = useTransition();
  const scrollRef = useRef(null);
  const cursorRef = useRef(null); // message id the next poll starts after
  const pollingRef = useRef(false);
  const inputRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  // Fetch newer messages and add them. Until one succeeds the thread stays in its
  // loading state: a failure must never look like an empty conversation.
  const poll = useCallback(async () => {
    if (pollingRef.current) return; // a slow one is still on its way
    pollingRef.current = true;
    const after = cursorRef.current;
    const qs = after ? `?after=${encodeURIComponent(after)}` : "";
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Request failed");
      const { messages: listed = [] } = await res.json();
      cursorRef.current = nextCursor(listed) ?? after;
      setMessages((current) => mergeMessages(current, listed));
      setLoading(false);
      setOffline(false);
    } catch {
      setOffline(true); // the next poll tries again
    } finally {
      pollingRef.current = false;
    }
  }, [conversationId]);

  // ChatApp remounts this (key={conversation.id}) per conversation, so initial
  // state (loading=true, no messages) is already correct — just load + poll.
  useEffect(() => {
    const first = setTimeout(poll, 0);
    const timer = setInterval(poll, POLL_MS);
    window.addEventListener("focus", poll);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [poll]);

  // Keep pinned to the newest message as the thread grows.
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  // Ready to type straight away, except on touch, where it would throw the
  // on-screen keyboard over the conversation.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  // Mark read when the thread opens and when new messages arrive while it's on
  // screen. In a background tab nobody has seen them, so wait until it's shown.
  useEffect(() => {
    if (loading) return;
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", markRead);
      markConversationReadAction(conversationId)
        .then((res) => {
          if (res.ok) announceRead("messages");
          onActivity?.();
        })
        .catch(() => {}); // stays unread; the next message or visit retries
    };
    document.addEventListener("visibilitychange", markRead);
    markRead();
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [conversationId, loading, messages.length, onActivity]);

  function insertEmoji(emoji) {
    const at = inputRef.current?.selectionStart ?? draft.length;
    const next = draft.slice(0, at) + emoji + draft.slice(inputRef.current?.selectionEnd ?? at);
    if (next.length <= LIMITS.messageLength) setDraft(next);
  }

  function send(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || pending) return;
    setError("");
    setDraft("");
    startTransition(async () => {
      const res = await attempt(sendMessageAction(conversationId, { content }));
      if (res.ok && res.data) {
        setMessages((current) => mergeMessages(current, [res.data]));
        onActivity?.();
      } else {
        setDraft(content); // restore so the text isn't lost
        setError(res.error?.message ?? "Couldn't send your message.");
      }
    });
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border px-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className="rounded-full lg:hidden"
          aria-label="Back to conversations"
          onClick={onBack}
        >
          <ArrowLeft />
        </Button>
        <ThreadTitle conversation={conversation} />
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        {loading ? (
          <div className="flex h-full flex-col items-center justify-center gap-3">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            {offline && (
              <p role="status" className="text-sm text-muted-foreground">
                Couldn&apos;t load the messages. Trying again…
              </p>
            )}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <ConversationAvatar conversation={conversation} className="size-16 text-xl" />
            <p className="font-semibold text-foreground">{conversation.title}</p>
            <p className="text-sm text-muted-foreground">No messages yet. Say hello.</p>
          </div>
        ) : (
          <MessageList messages={messages} isGroup={conversation.isGroup} />
        )}
      </div>

      <form onSubmit={send} className="border-t border-border p-3">
        {offline && !loading && (
          <p role="status" className="mb-2 text-xs text-muted-foreground">
            Connection lost. Trying again…
          </p>
        )}
        {error && (
          <p role="alert" className="mb-2 text-xs text-destructive">
            {error}
          </p>
        )}
        <div className="flex items-end gap-1 rounded-3xl bg-muted p-1.5 focus-within:ring-2 focus-within:ring-ring">
          <span className="flex size-9 shrink-0 items-center justify-center">
            <EmojiPicker onPick={insertEmoji} />
          </span>
          <label htmlFor={`msg-${conversationId}`} className="sr-only">
            Message
          </label>
          <Textarea
            ref={inputRef}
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
            className="max-h-32 min-h-9 resize-none border-0 bg-transparent px-1 py-2 focus-visible:ring-0 dark:bg-transparent"
          />
          <Button
            type="submit"
            size="icon-lg"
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

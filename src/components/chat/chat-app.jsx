"use client";

// Messages page shell (Milestone 20). Two panes on desktop (inbox + open
// thread); on phones and tablets one pane at a time (inbox, or thread with a back button).
// The inbox is refreshed by polling /api/conversations; the open thread polls
// its own messages (MessageThread). Starts from server-rendered data, so there's
// no empty flash.
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MessagesSquare } from "lucide-react";
import { createConversationAction } from "@/app/actions";
import { ConversationList } from "./conversation-list";
import { MessageThread } from "./message-thread";
import { NewMessageDialog } from "./new-message-dialog";
import { NobodyToMessage, PeopleToMessage } from "./people-to-message";

const LIST_POLL_MS = 6000;

export function ChatApp({ initialConversations, initialContacts }) {
  const [conversations, setConversations] = useState(initialConversations);
  const [contacts, setContacts] = useState(initialContacts); // { following, followers }
  const [selectedId, setSelectedId] = useState(null);
  // The chat opened last. A new 1:1 chat isn't in the inbox until its first message.
  const [opened, setOpened] = useState(null);
  const [openingId, setOpeningId] = useState(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();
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

  const refreshContacts = useCallback(async () => {
    try {
      const res = await fetch("/api/users/following", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (mounted.current) {
        setContacts({ following: data.users ?? [], followers: data.followers ?? [] });
      }
    } catch {
      /* keep the people we have */
    }
  }, []);

  useEffect(() => {
    // Coming back to this page can show a cached copy from before a new follow
    // or message.
    const first = setTimeout(() => {
      refreshList();
      refreshContacts();
    }, 0);
    const timer = setInterval(refreshList, LIST_POLL_MS);
    const onFocus = () => {
      refreshList();
      refreshContacts();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refreshList, refreshContacts]);

  const selected =
    conversations.find((c) => c.id === selectedId) ?? (opened?.id === selectedId ? opened : null);

  const inInbox = new Set(
    conversations.filter((c) => !c.isGroup && c.others[0]).map((c) => c.others[0].username)
  );
  const everyone = [
    ...contacts.following.map((user) => ({ ...user, relation: "Following" })),
    ...contacts.followers.map((user) => ({ ...user, relation: "Follows you" })),
  ];
  const people = everyone.filter((user) => !inInbox.has(user.username));

  function handleCreated(conversation) {
    setOpened(conversation);
    setSelectedId(conversation.id);
    refreshList();
  }

  function openChatWith(person) {
    setError("");
    setOpeningId(person.id);
    startTransition(async () => {
      try {
        const res = await createConversationAction({ memberIds: [person.id], title: "" });
        if (res.ok && res.data) handleCreated(res.data);
        else setError(res.error?.message ?? "Couldn't open the chat.");
      } catch {
        setError("Couldn't open the chat. Check your connection and try again.");
      } finally {
        setOpeningId(null);
      }
    });
  }

  return (
    // Fills the column (on phones, between the top bar and the tab bar).
    <div className="flex h-[calc(100dvh-8.5rem)] min-h-96 overflow-hidden md:h-dvh">
      {/* Inbox. Hidden on smaller screens while a thread is open. */}
      <div
        className={`${selected ? "hidden lg:flex" : "flex"} w-full flex-col lg:w-88 lg:shrink-0 lg:border-r lg:border-border`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border px-5">
          <h1 className="text-lg font-semibold text-foreground">Messages</h1>
          <NewMessageDialog
            contacts={contacts}
            refreshContacts={refreshContacts}
            onCreated={handleCreated}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {error && (
            <p role="alert" className="px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {conversations.length > 0 && (
            <ConversationList
              conversations={conversations}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          )}
          {everyone.length === 0 ? (
            <NobodyToMessage />
          ) : (
            <PeopleToMessage
              people={people}
              activeUsername={selected && !selected.isGroup ? selected.others[0]?.username : null}
              openingId={openingId}
              onOpen={openChatWith}
            />
          )}
        </div>
      </div>

      {/* Open thread, or a hint on larger screens. */}
      <div className={`${selected ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
        {selected ? (
          <MessageThread
            key={selected.id}
            conversation={selected}
            onBack={() => setSelectedId(null)}
            onActivity={refreshList}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
              <MessagesSquare className="size-8" aria-hidden="true" />
            </span>
            <p className="font-semibold text-foreground">Your messages</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              {everyone.length + conversations.length > 0
                ? "Open a chat, or pick someone on the left to start one."
                : "Follow someone first, then your chats with them will open here."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

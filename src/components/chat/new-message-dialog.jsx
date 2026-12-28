"use client";

// Start a new conversation (Milestone 20). Lists the people you follow and those
// who follow you; the search box finds anyone else. Pick one (a 1:1 DM) or
// several (a group, with an optional title), and create it. The service de-dupes
// a 1:1 so you never get parallel threads with the same person.
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, PenSquare, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/shared/user-avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LIMITS } from "@/lib/validation";
import { createConversationAction } from "@/app/actions";

function PeopleList({ label, showLabel, people, onPick }) {
  if (people.length === 0) return null;
  return (
    <>
      {showLabel && (
        <p className="px-2 pt-1 pb-1 text-xs font-medium text-muted-foreground">{label}</p>
      )}
      <ul aria-label={label}>
        {people.map((u) => (
          <li key={u.id}>
            <button
              type="button"
              onClick={() => onPick(u)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
            >
              <UserAvatar user={u} className="size-9" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-foreground">{u.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  @{u.username}
                  {u.role ? ` · ${u.role}` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

export function NewMessageDialog({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchedFor, setSearchedFor] = useState(""); // the query `results` belongs to
  const [contacts, setContacts] = useState(null); // { following, followers }; null = not loaded
  const [contactsFailed, setContactsFailed] = useState(false);
  const [selected, setSelected] = useState([]); // array of { id, name, username, ... }
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const seq = useRef(0);

  const isGroup = selected.length > 1;

  // Reset everything when the dialog closes (in the event handler, not an
  // effect, so there's no cascading setState-in-effect).
  function handleOpenChange(next) {
    setOpen(next);
    if (!next) {
      setQuery("");
      setResults([]);
      setSelected([]);
      setTitle("");
      setError("");
    } else {
      loadContacts();
    }
  }

  // Refetched on every open, so a new follow shows up without a page reload.
  async function loadContacts() {
    setContactsFailed(false);
    try {
      const res = await fetch("/api/users/following", { cache: "no-store" });
      if (!res.ok) throw new Error("Request failed");
      const data = await res.json();
      setContacts({ following: data.users ?? [], followers: data.followers ?? [] });
    } catch {
      setContactsFailed(true);
    }
  }

  // Debounced user search. All setState happens inside the (async) timer
  // callback, never synchronously in the effect body.
  useEffect(() => {
    const q = query.trim();
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      if (!q) {
        if (mine === seq.current) {
          setResults([]);
          setSearchedFor("");
        }
        return;
      }
      let users = [];
      let failed = false;
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Request failed");
        users = (await res.json()).users ?? [];
      } catch {
        failed = true; // say so: an error must not read as "nobody by that name"
      }
      if (mine !== seq.current) return;
      setResults(users);
      setSearchFailed(failed);
      setSearchedFor(q);
    }, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const selectedIds = new Set(selected.map((u) => u.id));
  const unselected = (list) => (list ?? []).filter((u) => !selectedIds.has(u.id));
  const isSearching = query.trim().length > 0;
  const found = unselected(results);
  const following = unselected(contacts?.following);
  const followers = unselected(contacts?.followers);
  // Results are for an older query until the debounced search comes back.
  const loadingPeople = isSearching
    ? searchedFor !== query.trim()
    : contacts === null && !contactsFailed;
  const nobody = isSearching ? found.length === 0 : following.length + followers.length === 0;
  const emptyMessage = isSearching
    ? searchFailed
      ? "Search isn't working right now. Try again in a moment."
      : "No people found."
    : contactsFailed
      ? "Couldn't load your people. You can still search."
      : contacts?.following.length || contacts?.followers.length
        ? "Everyone here is selected. Search to add someone else."
        : "People you follow, and people who follow you, show up here. Search for anyone else above.";

  function toggle(user) {
    setSelected((current) =>
      current.some((u) => u.id === user.id)
        ? current.filter((u) => u.id !== user.id)
        : [...current, user]
    );
    setQuery("");
    setResults([]);
  }

  function submit() {
    if (selected.length === 0 || pending) return;
    setError("");
    startTransition(async () => {
      const res = await createConversationAction({
        memberIds: selected.map((u) => u.id),
        title: isGroup ? title : "",
      });
      if (res.ok && res.data) {
        setOpen(false);
        onCreated?.(res.data);
      } else {
        setError(res.error?.message ?? "Couldn't start the conversation.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant="brand" size="sm" className="rounded-full font-semibold" />
        }
      >
        <PenSquare />
        New message
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            Pick one person for a direct message, or several for a group.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          {selected.length > 0 && (
            <ul className="flex flex-wrap gap-1.5" aria-label="Selected people">
              {selected.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => toggle(u)}
                    className="flex items-center gap-1.5 rounded-full bg-brand-soft py-1 pr-2 pl-1 text-xs font-medium text-brand-soft-foreground"
                  >
                    <UserAvatar user={u} className="size-5" />
                    {u.name}
                    <X className="size-3.5" aria-label={`Remove ${u.name}`} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {isGroup && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="group-title" className="text-sm font-medium text-foreground">
                Group name <span className="text-muted-foreground">(optional)</span>
              </label>
              <Input
                id="group-title"
                value={title}
                maxLength={LIMITS.groupTitleLength}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend hackathon"
              />
            </div>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search people by name or @username"
              className="pl-9"
              aria-label="Search people"
            />
          </div>

          <div className="min-h-24 max-h-60 overflow-y-auto">
            {loadingPeople ? (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : nobody ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{emptyMessage}</p>
            ) : isSearching ? (
              <PeopleList label="Search results" people={found} onPick={toggle} />
            ) : (
              <>
                <PeopleList label="People you follow" showLabel people={following} onPick={toggle} />
                <PeopleList label="Follows you" showLabel people={followers} onPick={toggle} />
              </>
            )}
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button
            type="button"
            onClick={submit}
            disabled={selected.length === 0 || pending}
            className="w-full rounded-full font-semibold"
          >
            {pending ? "Starting…" : isGroup ? "Start group chat" : "Start conversation"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

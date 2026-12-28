"use client";

// Start a new conversation (Milestone 20). Search real users, pick one (a 1:1
// DM) or several (a group, with an optional title), and create it. The service
// de-dupes a 1:1 so you never get parallel threads with the same person.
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

export function NewMessageDialog({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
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
          setSearching(false);
        }
        return;
      }
      setSearching(true);
      try {
        const res = await fetch(`/api/users/search?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
        });
        const data = res.ok ? await res.json() : { users: [] };
        if (mine === seq.current) setResults(data.users ?? []);
      } catch {
        if (mine === seq.current) setResults([]);
      } finally {
        if (mine === seq.current) setSearching(false);
      }
    }, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [query]);

  const selectedIds = new Set(selected.map((u) => u.id));
  const visibleResults = results.filter((u) => !selectedIds.has(u.id));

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
            {searching ? (
              <div className="flex justify-center py-6">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : query.trim() && visibleResults.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No people found.</p>
            ) : (
              <ul>
                {visibleResults.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => toggle(u)}
                      className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-muted"
                    >
                      <UserAvatar user={u} className="size-9" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {u.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          @{u.username}
                          {u.role ? ` · ${u.role}` : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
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

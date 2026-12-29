"use client";

// DB-backed poll (Milestone 19). Before voting, each option is a button; after
// voting (or once results are in) it becomes a result bar with percentage and
// count, with the viewer's own choice highlighted. Voting is confirmed by the
// server action, which returns the authoritative results. Rendered only in the
// signed-in DB feed, so a viewer is always authenticated.
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { attempt } from "@/lib/attempt";
import { cn } from "@/lib/utils";
import { votePollAction } from "@/app/actions";

function pct(votes, total) {
  return total > 0 ? Math.round((votes / total) * 100) : 0;
}

export function DbPoll({ poll }) {
  const [options, setOptions] = useState(poll.options);
  const [total, setTotal] = useState(poll.totalVotes);
  const [votedOptionId, setVotedOptionId] = useState(poll.votedOptionId);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const voted = votedOptionId !== null;

  function vote(optionId) {
    if (voted || pending) return;
    setError("");
    // Optimistic: mark the choice and bump its count + the total.
    const prev = { options, total, votedOptionId };
    setVotedOptionId(optionId);
    setTotal((t) => t + 1);
    setOptions((current) =>
      current.map((o) => (o.id === optionId ? { ...o, votes: o.votes + 1 } : o))
    );
    startTransition(async () => {
      const res = await attempt(votePollAction(poll.id, optionId));
      if (res.ok && res.data) {
        setOptions(res.data.options);
        setTotal(res.data.totalVotes);
        setVotedOptionId(res.data.votedOptionId);
      } else {
        setOptions(prev.options);
        setTotal(prev.total);
        setVotedOptionId(prev.votedOptionId);
        setError(res.error?.message ?? "Could not record your vote.");
      }
    });
  }

  return (
    <div className="mt-3" aria-label="Poll">
      <ul className="space-y-2">
        {options.map((option) => {
          const percent = pct(option.votes, total);
          const chosen = option.id === votedOptionId;
          if (!voted) {
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => vote(option.id)}
                  disabled={pending}
                  className="flex w-full items-center justify-between gap-2 rounded-full border border-brand/40 px-4 py-2 text-left text-sm font-medium text-brand-soft-foreground transition-colors hover:border-brand hover:bg-brand-soft disabled:opacity-60"
                >
                  <span className="truncate">{option.text}</span>
                </button>
              </li>
            );
          }
          return (
            <li key={option.id}>
              <div
                className={cn(
                  "relative overflow-hidden rounded-full border px-4 py-2",
                  chosen ? "border-brand" : "border-border"
                )}
              >
                <div
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full",
                    chosen ? "bg-brand-soft" : "bg-muted"
                  )}
                  style={{ width: `${percent}%` }}
                  aria-hidden="true"
                />
                <div className="relative flex items-center justify-between gap-2 text-sm">
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                    <span className="truncate">{option.text}</span>
                    {chosen && <Check className="size-4 shrink-0 text-brand-soft-foreground" />}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{percent}%</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {total} {total === 1 ? "vote" : "votes"}
          {voted ? "" : " · Tap an option to vote"}
        </p>
      )}
    </div>
  );
}

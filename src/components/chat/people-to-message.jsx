"use client";

// Below the inbox: people the viewer can start a chat with (those they follow,
// then their followers), or, when there is nobody, how to change that.
import { Loader2, UserPlus } from "lucide-react";
import { AppLink } from "@/components/shared/app-link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { paths } from "@/lib/paths";

// `people` rows are picker users plus `relation` ("Following" / "Follows you").
export function PeopleToMessage({ people, activeUsername, openingId, onOpen }) {
  if (people.length === 0) return null;
  return (
    <section aria-labelledby="people-to-message" className="mt-4">
      <h2
        id="people-to-message"
        className="px-3 pb-2 text-xs font-semibold text-muted-foreground"
      >
        People you can message
      </h2>
      <ul aria-labelledby="people-to-message" className="space-y-1">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              onClick={() => onOpen(person)}
              disabled={openingId !== null}
              aria-current={person.username === activeUsername || undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring",
                person.username === activeUsername && "bg-muted hover:bg-muted"
              )}
            >
              <UserAvatar user={person} className="size-10 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-foreground">
                  {person.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  @{person.username}
                </span>
              </span>
              {openingId === person.id ? (
                <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Opening" />
              ) : (
                <span className="shrink-0 text-[11px] text-muted-foreground">{person.relation}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NobodyToMessage() {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand-soft-foreground">
        <UserPlus className="size-6" aria-hidden="true" />
      </span>
      <div className="space-y-1">
        <p className="font-semibold text-foreground">You don&apos;t follow anyone yet</p>
        <p className="text-sm text-muted-foreground">
          You need to follow someone in order to message them. Once you do, or someone follows you,
          they&apos;ll show up here.
        </p>
      </div>
      <AppLink
        href={paths.explore}
        className={cn(buttonVariants({ variant: "brand", size: "lg" }), "rounded-full px-4")}
      >
        <UserPlus />
        Find people to follow
      </AppLink>
    </div>
  );
}

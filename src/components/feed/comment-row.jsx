// How a comment is laid out: photo on the left, name, handle and time on one
// line, then the text and its buttons. `connected` draws the line down to the
// next comment of the same thread. No hooks, so any component can use it.
import Link from "next/link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { paths } from "@/lib/paths";

// The comments reach the edges of the post card, past its photo column.
export const commentsBleed = "-mr-4 -ml-17";

export function CommentRow({ author, time, menu, connected = false, children }) {
  return (
    <div className="flex gap-3 px-4 pt-3">
      <div className="flex shrink-0 flex-col items-center">
        {author ? (
          <Link href={paths.developer(author.username)} tabIndex={-1} aria-hidden="true" className="rounded-full">
            <UserAvatar user={author} size="lg" />
          </Link>
        ) : (
          <span className="size-10 rounded-full bg-muted" aria-hidden="true" />
        )}
        {connected && <span className="mt-1 -mb-2 w-0.5 flex-1 rounded-full bg-border" aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1 pb-2">
        {author && (
          <div className="flex h-5 items-center gap-1 text-sm">
            <Link
              href={paths.developer(author.username)}
              className="truncate font-bold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {author.name}
            </Link>
            <span className="min-w-0 truncate text-muted-foreground">@{author.username}</span>
            <span className="shrink-0 text-muted-foreground">· {time}</span>
            {menu && <span className="-mr-1.5 ml-auto shrink-0">{menu}</span>}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

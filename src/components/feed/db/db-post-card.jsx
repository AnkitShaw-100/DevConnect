// A DB-backed post card (Milestone 11): renders a SERIALIZED post (feed/search/
// bookmarks shape) with real, persisted interactions. No hooks itself, so a
// client list (DbFeedClient) can render it; the footer is a client island.
//
// Clicking a card opens the post's page: the time is a link stretched over the
// whole card, and everything with its own click sits above it (z-10). On that
// page the card gets `thread`, the post's comments, and shows them below.
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TimeAgo } from "@/components/shared/time-ago";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { DbPostActions } from "./db-post-actions";
import { DbPoll } from "./db-poll";
import { paths } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { isVideoUrl } from "@/lib/media";
import { extractHashtags, splitHashtags } from "@/lib/validation";

const TYPE_LABEL = { TEXT: null, CODE: "Code", SHOWCASE: "Showcase", QUESTION: "Question" };

export function DbPostCard({ post, viewerUsername, thread }) {
  const detail = Boolean(thread);
  const profile = paths.developer(post.author.username);
  const inline = new Set(extractHashtags(post.content).map((t) => t.toLowerCase()));
  const extraTags = post.tags.filter((t) => !inline.has(t.toLowerCase()));
  const typeLabel = TYPE_LABEL[post.type];

  return (
    <Card className="scroll-mt-16 gap-0 py-0" id={detail ? undefined : post.id}>
      <article
        className={cn("relative flex gap-3 px-4 pt-3 pb-1", !detail && "transition-colors hover:bg-foreground/3")}
        aria-label={`Post by ${post.author.name}`}
      >
        <Link href={profile} tabIndex={-1} aria-hidden="true" className="relative z-10 h-fit shrink-0 rounded-full">
          <UserAvatar user={post.author} size="lg" />
        </Link>
        <div className="min-w-0 flex-1">
        {/* Why the recommender picked it (Milestones 23 and 24). */}
        {post.reason && !detail && (
          <p className="mb-0.5 truncate text-xs text-muted-foreground">
            {post.reason.topic ? `Because you like ${post.reason.topic}` : "Popular with people who like what you like"}
          </p>
        )}
        <header className="flex items-center gap-1 text-[15px]">
          <Link
            href={profile}
            className="relative z-10 truncate font-bold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {post.author.name}
          </Link>
          <span className="min-w-0 truncate text-muted-foreground">@{post.author.username}</span>
          <span className="shrink-0 text-muted-foreground">
            ·{" "}
            {detail ? (
              <TimeAgo date={post.createdAt} />
            ) : (
              <Link
                href={paths.post(post.id)}
                className="outline-none after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              >
                <span className="sr-only">Open post, </span>
                <TimeAgo date={post.createdAt} />
              </Link>
            )}
          </span>
          {typeLabel && (
            <Badge variant="secondary" className="ml-auto shrink-0">
              {typeLabel}
            </Badge>
          )}
        </header>

        <div>
          {post.content && (
            <p className={cn("mt-0.5 leading-relaxed break-words whitespace-pre-line text-foreground", detail ? "text-base" : "text-[15px]")}>
              {splitHashtags(post.content).map((part, index) =>
                part.tag ? (
                  <span key={index} className="text-muted-foreground">
                    {part.text}
                  </span>
                ) : (
                  part.text
                )
              )}
            </p>
          )}
          {extraTags.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Technologies">
              {extraTags.map((tag) => (
                <li key={tag}>
                  <TechTag>{tag}</TechTag>
                </li>
              ))}
            </ul>
          )}

          {post.poll && <DbPoll postId={post.id} poll={post.poll} signedIn={Boolean(viewerUsername)} />}

          {post.images?.length > 0 && (
            <ul
              aria-label="Post media"
              className={cn("mt-3 grid gap-2", post.images.length > 1 && "grid-cols-2")}
            >
              {post.images.map((src, index) =>
                isVideoUrl(src) ? (
                  <li
                    key={`${post.id}-media-${index}`}
                    className="relative z-10 overflow-hidden rounded-2xl border border-border bg-muted"
                  >
                    <video
                      src={src}
                      controls
                      preload="metadata"
                      className={cn(
                        "w-full object-contain",
                        post.images.length > 1 ? "aspect-square" : "max-h-96"
                      )}
                    />
                  </li>
                ) : (
                  <li
                    key={`${post.id}-media-${index}`}
                    className="overflow-hidden rounded-2xl border border-border bg-muted"
                  >
                    {/* Remote media (Supabase/Giphy URLs); next/image isn't used so
                        no per-host config is needed and animated GIFs play. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`Media shared by ${post.author.name}`}
                      loading="lazy"
                      className={cn(
                        "w-full object-cover",
                        post.images.length > 1 ? "aspect-square" : "max-h-96"
                      )}
                    />
                  </li>
                )
              )}
            </ul>
          )}
        </div>

        <DbPostActions post={post} viewerUsername={viewerUsername} thread={thread} />
        </div>
      </article>
    </Card>
  );
}

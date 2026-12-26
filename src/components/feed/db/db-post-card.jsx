// A DB-backed post card (Milestone 11): renders a SERIALIZED post (feed/search/
// bookmarks shape) with real, persisted interactions. No hooks itself, so a
// client list (DbFeedClient) can render it; the footer is a client island.
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { DbPostActions } from "./db-post-actions";
import { DbPoll } from "./db-poll";
import { paths } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { isVideoUrl } from "@/lib/media";
import { formatDate } from "@/lib/format";
import { extractHashtags, splitHashtags } from "@/lib/validation";

const TYPE_LABEL = { TEXT: null, CODE: "Code", SHOWCASE: "Showcase", QUESTION: "Question" };

export function DbPostCard({ post, viewerUsername }) {
  const profile = paths.developer(post.author.username);
  const inline = new Set(extractHashtags(post.content).map((t) => t.toLowerCase()));
  const extraTags = post.tags.filter((t) => !inline.has(t.toLowerCase()));
  const typeLabel = TYPE_LABEL[post.type];

  return (
    <Card className="scroll-mt-20 gap-0 py-0 shadow-xs" id={post.id}>
      <article aria-label={`Post by ${post.author.name}`}>
        <header className="flex items-start gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <Link href={profile} tabIndex={-1} aria-hidden="true" className="rounded-full">
            <UserAvatar user={post.author} size="lg" />
          </Link>
          <div className="min-w-0 flex-1">
            <Link
              href={profile}
              className="block truncate font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {post.author.name}
            </Link>
            <p className="truncate text-xs text-muted-foreground">
              @{post.author.username}
              {post.author.role ? ` · ${post.author.role}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              <time dateTime={post.createdAt}>{formatDate(post.createdAt)}</time>
            </p>
          </div>
          {typeLabel && (
            <Badge variant="secondary" className="shrink-0">
              {typeLabel}
            </Badge>
          )}
        </header>

        <div className="px-4 pt-3 sm:px-5">
          {post.content && (
            <p className="text-[15px] leading-relaxed break-words whitespace-pre-line text-foreground">
              {splitHashtags(post.content).map((part, index) =>
                part.tag ? (
                  <span key={index} className="text-brand-soft-foreground">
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

          {post.poll && <DbPoll poll={post.poll} />}

          {post.images?.length > 0 && (
            <ul
              aria-label="Post media"
              className={cn("mt-3 grid gap-2", post.images.length > 1 && "grid-cols-2")}
            >
              {post.images.map((src, index) =>
                isVideoUrl(src) ? (
                  <li
                    key={`${post.id}-media-${index}`}
                    className="overflow-hidden rounded-2xl border border-border bg-muted"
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

        <DbPostActions post={post} viewerUsername={viewerUsername} />
      </article>
    </Card>
  );
}

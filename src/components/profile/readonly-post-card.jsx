import { Heart, MessageCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { DbPoll } from "@/components/feed/db/db-poll";
import { cn } from "@/lib/utils";
import { isVideoUrl } from "@/lib/media";
import { formatCount, formatDate } from "@/lib/format";
import { extractHashtags, splitHashtags } from "@/lib/validation";

// A server-rendered, read-only rendering of a real (database) post for the
// signed-in user's profile (Milestone 8). It shows the user's own posts without
// the like/comment/bookmark controls, but renders the full post body — text,
// media (Milestone 17) and polls (Milestone 19, interactive via DbPoll).
export function ReadonlyPostCard({ post }) {
  const inline = new Set(extractHashtags(post.content).map((t) => t.toLowerCase()));
  const extraTags = post.tags.filter((t) => !inline.has(t.toLowerCase()));

  return (
    <Card className="gap-0 py-0 shadow-xs">
      <article aria-label={`Post by ${post.author.name}`}>
        <header className="flex items-start gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <UserAvatar user={post.author} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-foreground">{post.author.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              @{post.author.username}
              {post.author.role ? ` · ${post.author.role}` : ""}
            </p>
            <p className="text-xs text-muted-foreground">
              <time dateTime={post.createdAt}>{formatDate(post.createdAt)}</time>
            </p>
          </div>
        </header>

        <div className="px-4 pt-3 pb-4 sm:px-5">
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

          <div className="mt-3 flex items-center gap-5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Heart className="size-4" aria-hidden="true" />
              {formatCount(post.counts.likes)}
              <span className="sr-only"> likes</span>
            </span>
            <span className="flex items-center gap-1.5">
              <MessageCircle className="size-4" aria-hidden="true" />
              {formatCount(post.counts.comments)}
              <span className="sr-only"> comments</span>
            </span>
          </div>
        </div>
      </article>
    </Card>
  );
}

import { Heart, MessageCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatCount, formatDate } from "@/lib/format";
import { extractHashtags, splitHashtags } from "@/lib/validation";

// A server-rendered, read-only rendering of a real (database) post for the
// signed-in user's profile (Milestone 8). The interactive feed card runs on
// the dummy-data interactions provider and a different post shape; wiring the
// live feed to the database is Milestone 9. Until then this shows the user's
// real posts without the like/comment controls.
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

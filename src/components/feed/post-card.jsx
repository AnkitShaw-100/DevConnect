import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PostActions } from "@/components/feed/post-actions";
import { PostMenu } from "@/components/feed/post-menu";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { paths } from "@/lib/paths";
import { cn } from "@/lib/utils";
import { extractHashtags, splitHashtags } from "@/lib/validation";

/*
 * A post is composed of small parts. The static ones (header, body, tags)
 * have no hooks, so they render on the server; the interactive ones
 * (PostMenu, PostActions) are Client Component islands. PostCard has no
 * hooks either, so a Client Component can render it too (see NewPosts),
 * for posts that only exist in the browser.
 */

function PostHeader({ post, canDelete, detail }) {
  const { author } = post;
  const profile = paths.developer(author.username);

  return (
    <header className="flex items-center gap-1 text-[15px]">
      <Link
        href={profile}
        className="relative z-10 truncate font-bold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
      >
        {author.name}
      </Link>
      <span className="min-w-0 truncate text-muted-foreground">@{author.username}</span>
      <span className="shrink-0 text-muted-foreground">
        ·{" "}
        {detail ? (
          <time>{post.timestamp}</time>
        ) : (
          // Stretched over the whole card, so clicking the post opens it.
          // Everything with its own click sits above it (z-10).
          <Link
            href={paths.post(post.id)}
            className="outline-none after:absolute after:inset-0 hover:underline focus-visible:underline focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset"
          >
            <span className="sr-only">Open post, </span>
            <time>{post.timestamp}</time>
          </Link>
        )}
      </span>
      <span className="relative z-10 ml-auto">
        <PostMenu post={post} canDelete={canDelete} />
      </span>
    </header>
  );
}

// Chips for tags that aren't already written as #hashtags in the text.
function PostTags({ tags, content }) {
  const inline = new Set(extractHashtags(content).map((tag) => tag.toLowerCase()));
  const extra = tags.filter((tag) => !inline.has(tag.toLowerCase()));
  if (!extra.length) return null;
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Technologies">
      {extra.map((tag) => (
        <li key={tag}>
          <TechTag>{tag}</TechTag>
        </li>
      ))}
    </ul>
  );
}

// Post text with #hashtags highlighted.
function PostText({ content, detail }) {
  if (!content) return null;
  return (
    <p className={cn("mt-0.5 leading-relaxed break-words whitespace-pre-line text-foreground", detail ? "text-base" : "text-[15px]")}>
      {splitHashtags(content).map((part, index) =>
        part.tag ? (
          <span key={index} className="text-muted-foreground">
            {part.text}
          </span>
        ) : (
          part.text
        )
      )}
    </p>
  );
}

// Images attached to a post (posts written in this session; blob: URLs).
function PostImages({ images }) {
  if (!images?.length) return null;
  return (
    <ul
      aria-label="Images"
      className={`mt-3 grid gap-1 overflow-hidden rounded-2xl ring-1 ring-foreground/10 ${images.length > 1 ? "grid-cols-2" : ""}`}
    >
      {images.map((image) => (
        <li key={image.url}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local blob: URLs can't use next/image */}
          <img
            src={image.url}
            alt={image.alt}
            className={`w-full object-cover ${images.length > 1 ? "aspect-square" : "max-h-[28rem]"}`}
          />
        </li>
      ))}
    </ul>
  );
}

function PostBody({ post, detail }) {
  return (
    <div>
      <PostText content={post.content} detail={detail} />
      <PostImages images={post.images} />
      <PostTags tags={post.tags} content={post.content} />
    </div>
  );
}

// `detail`: on the post's own page, with its comments open.
export function PostCard({ post, detail = false }) {
  // Only posts the user wrote in this session can be deleted.
  const canDelete = Boolean(post.createdLocally);

  return (
    <Card className="scroll-mt-16 gap-0 py-0" id={detail ? undefined : post.id}>
      <article
        className={cn("relative flex gap-3 px-4 pt-3 pb-1", !detail && "transition-colors hover:bg-foreground/3")}
        aria-label={`Post by ${post.author.name}`}
      >
        {/* Decorative duplicate of the name link: hidden from keyboard and screen readers. */}
        <Link
          href={paths.developer(post.author.username)}
          tabIndex={-1}
          aria-hidden="true"
          className="relative z-10 h-fit shrink-0 rounded-full"
        >
          <UserAvatar user={post.author} size="lg" />
        </Link>
        <div className="min-w-0 flex-1">
          <PostHeader post={post} canDelete={canDelete} detail={detail} />
          <PostBody post={post} detail={detail} />
          <PostActions post={post} detail={detail} />
        </div>
      </article>
    </Card>
  );
}

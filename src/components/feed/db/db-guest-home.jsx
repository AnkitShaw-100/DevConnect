// The home feed for logged-out visitors: the newest posts, read-only. Any
// interaction opens the sign-up prompt (see DbPostActions). Server component.
import Link from "next/link";
import { FileText } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { listFeed } from "@/server/services/posts";
import { DbPostCard } from "./db-post-card";

export async function DbGuestHome() {
  const { posts, nextCursor } = await listFeed(null);

  if (posts.length === 0) {
    return <EmptyState icon={FileText} title="No posts yet" description="Join DevConnect and write the first one." />;
  }
  return (
    <>
      <section aria-label="Feed">
        {posts.map((post) => (
          <DbPostCard key={post.id} post={post} />
        ))}
      </section>
      {nextCursor && (
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <p className="text-sm text-muted-foreground">There&apos;s more to read. Join to see posts picked for you.</p>
          <Link href="/register" className={cn(buttonVariants({ variant: "brand" }), "h-9 rounded-full px-5 font-bold")}>
            Create account
          </Link>
        </div>
      )}
    </>
  );
}

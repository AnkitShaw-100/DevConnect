import Link from "next/link";
import { PostCard } from "@/components/feed/post-card";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getFeedPosts } from "@/lib/developers";

// Logged-out landing (Milestone 18). No fake signed-in user: a public hero with
// sign-up CTAs over a live, viewable feed. Every interaction on the feed cards
// opens the sign-up prompt (see InteractionsProvider). Signed-in visitors are
// rewritten to the DB-backed /home by middleware and never see this.
function PublicHero() {
  return (
    <Card className="gap-0 p-5 sm:p-6">
      <h1 className="text-2xl font-bold text-foreground">See what developers are building</h1>
      <p className="mt-1 text-[15px] text-muted-foreground">
        A live feed from the DevConnect community. Sign up to follow developers, join the
        discussion, and get a feed tuned to you.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Link
          href="/register"
          className={cn(buttonVariants(), "rounded-full px-5 font-semibold")}
        >
          Create account
        </Link>
        <Link
          href="/login"
          className={cn(buttonVariants({ variant: "outline" }), "rounded-full px-5")}
        >
          Sign in
        </Link>
      </div>
    </Card>
  );
}

export function HomePage() {
  const posts = getFeedPosts();

  return (
    <div className="space-y-4">
      <PublicHero />
      <section aria-label="Feed" className="space-y-4">
        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </section>
    </div>
  );
}

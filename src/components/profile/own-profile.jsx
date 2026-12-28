import { FileText, Sparkles } from "lucide-react";
import Link from "next/link";
import { AppLink } from "@/components/shared/app-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { TechTag } from "@/components/shared/tech-tag";
import { ProfileHeader } from "@/components/profile/profile-header";
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog";
import { DbPostCard } from "@/components/feed/db/db-post-card";
import { paths } from "@/lib/paths";

// The signed-in user's own profile, rendered from the database (Milestone 8).
// Server component: real counts, editable fields, interests, and the user's
// real posts (read-only). The logged-out dummy profile is DeveloperProfilePage.
export function OwnProfile({ profile, posts }) {
  return (
    <div className="space-y-4">
      <ProfileHeader profile={profile} action={<EditProfileDialog profile={profile} />} />

      <Card className="gap-3 shadow-xs">
        <CardHeader>
          <CardTitle className="font-semibold">Interests</CardTitle>
          <CardAction>
            <Link
              href={paths.onboarding}
              className={buttonVariants({ variant: "ghost", size: "sm" })}
            >
              <Sparkles />
              {profile.interests.length ? "Edit interests" : "Pick interests"}
            </Link>
          </CardAction>
        </CardHeader>
        <CardContent>
          {profile.interests.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <li key={interest.slug}>
                  <TechTag>{interest.label}</TechTag>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-muted-foreground">
              Choose a few topics and we&apos;ll tailor your feed.
            </p>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="profile-posts" className="space-y-3">
        <h2 id="profile-posts" className="px-1 font-semibold text-foreground">
          Posts
        </h2>
        {posts.length ? (
          posts.map((post) => (
            <DbPostCard key={post.id} post={post} viewerUsername={profile.username} />
          ))
        ) : (
          <EmptyState
            icon={FileText}
            title="No posts yet"
            description="Share what you're working on and it will show up here."
          >
            <AppLink href={paths.home} className={buttonVariants({ size: "sm" })}>
              Write a post
            </AppLink>
          </EmptyState>
        )}
      </section>
    </div>
  );
}

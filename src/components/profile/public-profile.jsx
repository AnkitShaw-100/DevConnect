import Link from "next/link";
import { FileText, Pencil } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DbFollowButton } from "@/components/feed/db/db-follow-button";
import { DbPostCard } from "@/components/feed/db/db-post-card";
import { FollowButton } from "@/components/layout/follow-button";
import { ProfileHeader } from "@/components/profile/profile-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TechTag } from "@/components/shared/tech-tag";
import { paths } from "@/lib/paths";

function ProfileAction({ profile, viewer }) {
  if (profile.isViewer) {
    return (
      <Link href={paths.profile} className={buttonVariants({ variant: "outline", size: "sm" })}>
        <Pencil />
        Edit profile
      </Link>
    );
  }
  // Logged out, FollowButton opens the sign-up prompt.
  if (!viewer) return <FollowButton username={profile.username} name={profile.name} />;
  return (
    <DbFollowButton
      username={profile.username}
      name={profile.name}
      initialFollowing={profile.followedByViewer}
    />
  );
}

// Anyone's profile, from the database. The signed-in user's own editable
// profile is OwnProfile (/profile).
export function PublicProfile({ profile, posts, viewer }) {
  return (
    <div className="space-y-4">
      <ProfileHeader profile={profile} action={<ProfileAction profile={profile} viewer={viewer} />} />

      {profile.skills.length > 0 && (
        <Card className="gap-3">
          <CardHeader>
            <CardTitle className="font-semibold">Skills</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-wrap gap-1.5">
              {profile.skills.map((skill) => (
                <li key={skill}>
                  <TechTag>{skill}</TechTag>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="profile-posts" className="space-y-4">
        <h2 id="profile-posts" className="px-1 font-semibold text-foreground">
          Posts
        </h2>
        {posts.length ? (
          posts.map((post) => (
            <DbPostCard key={post.id} post={post} viewerUsername={viewer?.username} />
          ))
        ) : (
          <EmptyState
            icon={FileText}
            title="No posts yet"
            description={`${profile.name.split(" ")[0]} hasn't posted anything yet.`}
          />
        )}
      </section>
    </div>
  );
}

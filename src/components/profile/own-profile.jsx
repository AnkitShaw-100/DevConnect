import { BriefcaseBusiness, CalendarDays, FileText, MapPin, Sparkles } from "lucide-react";
import Link from "next/link";
import { AppLink } from "@/components/shared/app-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog";
import { ReadonlyPostCard } from "@/components/profile/readonly-post-card";
import { formatDate, formatNumber } from "@/lib/format";
import { paths } from "@/lib/paths";

// The signed-in user's own profile, rendered from the database (Milestone 8).
// Server component: real counts, editable fields, interests, and the user's
// real posts (read-only). The logged-out dummy profile is DeveloperProfilePage.
export function OwnProfile({ profile, posts }) {
  const stats = [
    { label: "Following", value: profile.counts.following },
    { label: "Followers", value: profile.counts.followers },
    { label: "Posts", value: profile.counts.posts },
  ];

  return (
    <div className="space-y-4">
      <Card className="gap-0 py-0 shadow-xs">
        <div data-slot="profile-banner" className="aspect-[3/1] max-h-52 w-full bg-muted" aria-hidden="true" />
        <div className="px-4 pb-5 sm:px-6">
          <div className="flex items-start justify-between gap-3">
            <UserAvatar
              user={profile}
              className="-mt-12 size-24 ring-4 ring-card sm:-mt-16 sm:size-32 [&_[data-slot=avatar-fallback]]:text-4xl sm:[&_[data-slot=avatar-fallback]]:text-5xl"
            />
            <div className="pt-3">
              <EditProfileDialog profile={profile} />
            </div>
          </div>

          <h1 className="mt-3 text-xl leading-tight font-bold tracking-tight text-foreground sm:text-2xl">
            {profile.name}
          </h1>
          <p className="text-[15px] text-muted-foreground">@{profile.username}</p>
          {profile.bio && (
            <p className="mt-3 text-[15px] leading-relaxed text-foreground">{profile.bio}</p>
          )}

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-muted-foreground">
            {profile.role && (
              <li className="flex items-center gap-1.5">
                <BriefcaseBusiness className="size-4" aria-hidden="true" />
                {profile.role}
              </li>
            )}
            {profile.location && (
              <li className="flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden="true" />
                {profile.location}
              </li>
            )}
            <li className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden="true" />
              Joined {formatDate(profile.joinedAt)}
            </li>
          </ul>

          <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-row-reverse items-baseline justify-end gap-1"
                data-stat={stat.label}
              >
                <dt className="text-muted-foreground">{stat.label}</dt>
                <dd className="font-bold text-foreground tabular-nums">{formatNumber(stat.value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Card>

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

      <Card className="gap-3 shadow-xs">
        <CardHeader>
          <CardTitle className="font-semibold">Skills</CardTitle>
        </CardHeader>
        <CardContent>
          {profile.skills.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {profile.skills.map((skill) => (
                <li key={skill}>
                  <TechTag>{skill}</TechTag>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-muted-foreground">
              Add your skills from <span className="font-medium text-foreground">Edit profile</span>.
            </p>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="profile-posts" className="space-y-3">
        <h2 id="profile-posts" className="px-1 font-semibold text-foreground">
          Posts
        </h2>
        {posts.length ? (
          posts.map((post) => <ReadonlyPostCard key={post.id} post={post} />)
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

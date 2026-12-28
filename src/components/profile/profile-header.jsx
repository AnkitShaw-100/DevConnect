import { BriefcaseBusiness, CalendarDays, MapPin } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/shared/user-avatar";
import { formatDate, formatNumber } from "@/lib/format";

// Header card of a database-backed profile: banner, avatar, bio, details and
// counts. `action` is the button on the right (Edit profile, Follow).
export function ProfileHeader({ profile, action }) {
  const stats = [
    { label: "Following", value: profile.counts.following },
    { label: "Followers", value: profile.counts.followers },
    { label: "Posts", value: profile.counts.posts },
  ];

  return (
    <Card className="gap-0 py-0 shadow-xs">
      <div
        data-slot="profile-banner"
        className="aspect-[3/1] max-h-52 w-full overflow-hidden rounded-t-xl bg-muted"
        aria-hidden="true"
      >
        {profile.bannerImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- user-uploaded cover of arbitrary size; next/image adds no real benefit here
          <img src={profile.bannerImage} alt="" className="h-full w-full object-cover" />
        ) : null}
      </div>
      <div className="px-4 pb-5 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <UserAvatar
            user={profile}
            className="-mt-12 size-24 ring-4 ring-card sm:-mt-16 sm:size-32 [&_[data-slot=avatar-fallback]]:text-4xl sm:[&_[data-slot=avatar-fallback]]:text-5xl"
          />
          <div className="pt-3">
            {action}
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
  );
}

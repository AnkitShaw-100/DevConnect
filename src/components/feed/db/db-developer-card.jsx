// DB-backed developer card (Milestone 11) for discovery/search grids. Takes a
// serialized developer; the follow button persists via the server action, or asks a
// logged-out visitor (`signedIn` false) to sign up.
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { FollowButton } from "@/components/layout/follow-button";
import { TechTag } from "@/components/shared/tech-tag";
import { UserAvatar } from "@/components/shared/user-avatar";
import { DbFollowButton } from "./db-follow-button";
import { paths } from "@/lib/paths";

export function DbDeveloperCard({ developer, showFollow = true, signedIn = true }) {
  return (
    <Card className="h-full gap-3 px-4 shadow-xs">
      <div className="flex items-start gap-3">
        <UserAvatar user={developer} size="lg" />
        <div className="min-w-0 flex-1">
          <Link
            href={paths.developer(developer.username)}
            className="block truncate font-semibold text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {developer.name}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{developer.role}</p>
        </div>
        {showFollow && !signedIn && <FollowButton username={developer.username} name={developer.name} />}
        {showFollow && signedIn && (
          <DbFollowButton
            username={developer.username}
            name={developer.name}
            initialFollowing={developer.followedByViewer ?? false}
          />
        )}
      </div>
      {developer.skills?.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${developer.name}'s skills`}>
          {developer.skills.slice(0, 3).map((skill) => (
            <li key={skill}>
              <TechTag>{skill}</TechTag>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

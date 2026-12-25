// Discovery for signed-in users (Milestone 11): developers you don't follow yet,
// most-followed first. Server component.
import { Compass } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { DbDeveloperCard } from "./db-developer-card";
import { listSuggestedDevelopers } from "@/server/services/users";

export async function DbExplore({ user }) {
  const developers = await listSuggestedDevelopers(user, { limit: 24 });

  return (
    <div className="space-y-4">
      <PageHeader title="Explore" description="Find developers to follow." />
      {developers.length === 0 ? (
        <EmptyState icon={Compass} title="Nobody new to show" description="You're following everyone we can suggest right now." />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {developers.map((developer) => (
            <li key={developer.username}>
              <DbDeveloperCard developer={developer} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

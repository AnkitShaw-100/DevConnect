import { connection } from "next/server";
import { redirect } from "next/navigation";
import { DbExplore } from "@/components/feed/db/db-explore";
import { getOptionalUser } from "@/server/current-user";

// Live developer discovery for signed-in users (Milestone 11). Reached via a
// middleware rewrite from "/explore" when a session is present; also directly
// accessible at /discover. Dynamic — reads the session and the database.
export default async function Page() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  return <DbExplore user={user} />;
}

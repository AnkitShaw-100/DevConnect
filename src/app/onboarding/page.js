import { connection } from "next/server";
import { redirect } from "next/navigation";
import { InterestPicker } from "@/components/onboarding/interest-picker";
import { getOptionalUser } from "@/server/current-user";
import { getInterestSlugs, listInterestOptions } from "@/server/services/users";

export const metadata = { title: "Choose your interests · DevConnect" };

// Interest onboarding (Milestone 8). Signed-in only — a session is required to
// save interests, so logged-out visitors are sent to sign in. Doubles as the
// "edit interests" screen (the picker pre-selects what's already chosen).
export default async function Page() {
  await connection(); // session read is request-time, not prerenderable
  const user = await getOptionalUser();
  if (!user) redirect("/login");

  const [options, selected] = await Promise.all([
    listInterestOptions(),
    getInterestSlugs(user.id),
  ]);
  return <InterestPicker options={options} initialSelected={selected} />;
}

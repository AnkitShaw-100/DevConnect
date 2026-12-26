import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getOptionalUser } from "@/server/current-user";

export const metadata = {
  title: "Bookmarks",
  description: "Posts you saved to read later on DevConnect.",
  alternates: { canonical: "/bookmarks" },
};

// Bookmarks are personal. Signed-in users are rewritten to the dynamic /saved
// route by middleware; a logged-out visitor has no saved posts, so send them to
// sign in (Milestone 18: no fake "me" for visitors).
export default async function Page() {
  await connection();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  // Signed-in requests are rewritten to /saved by middleware and never reach
  // here; this is a safety net.
  redirect("/saved");
}

import { ExplorePage } from "@/components/pages/explore-page";

export const metadata = {
  title: "Explore",
  description: "Discover developers to follow and trending technologies on DevConnect.",
  alternates: { canonical: "/explore" },
};

// Public demo explore — statically prerendered. Signed-in users are rewritten to
// the dynamic /discover route by middleware (see src/middleware.js), so this
// renders for logged-out visitors only.
export default function Page() {
  return <ExplorePage />;
}

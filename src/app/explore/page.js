import { ExplorePage } from "@/components/pages/explore-page";

// Public demo explore — statically prerendered. Signed-in users are rewritten to
// the dynamic /discover route by middleware (see src/middleware.js), so this
// renders for logged-out visitors only.
export default function Page() {
  return <ExplorePage />;
}

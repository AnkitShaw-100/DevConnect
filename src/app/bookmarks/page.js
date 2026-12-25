import { BookmarksPage } from "@/components/pages/bookmarks-page";

// Public demo bookmarks — statically prerendered. Signed-in users are rewritten
// to the dynamic /saved route by middleware (see src/middleware.js), so this
// renders for logged-out visitors only.
export default function Page() {
  return <BookmarksPage />;
}

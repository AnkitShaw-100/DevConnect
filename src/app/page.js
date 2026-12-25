import { HomePage } from "@/components/pages/home-page";

// Public demo home — statically prerendered (instant first paint, no per-request
// server render). Signed-in users are transparently rewritten to the dynamic
// /home route by middleware (see src/middleware.js), so this renders for
// logged-out visitors only. The dummy demo data retires at deploy/cleanup.
export default function Page() {
  return <HomePage />;
}

import Link from "next/link";
import { sessionRewritePaths } from "@/lib/paths";

// A drop-in next/link that won't prefetch a path which is statically prerendered
// for logged-out visitors but rewritten to a dynamic route for signed-in users
// (see src/middleware.js). Next.js 404s such a prefetch, which shows up as a
// console error for signed-in users. Click navigation is unaffected. For every
// other href, and whenever `prefetch` is passed explicitly, it behaves exactly
// like next/link. No hooks or server-only code, so it works in both Server and
// Client Components.
export function AppLink({ href, prefetch, ...props }) {
  const resolved =
    prefetch === undefined && typeof href === "string" && href in sessionRewritePaths
      ? false
      : prefetch;
  return <Link href={href} prefetch={resolved} {...props} />;
}

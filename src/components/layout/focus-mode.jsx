"use client";

// On pages that need the room (Messages), marks the shell so the right rail is
// hidden and the page takes its space; on sign-up and sign-in the whole shell is
// hidden and the page fills the screen. A marker the shell styles against, so the
// shell itself stays static; hidden, so it takes no grid cell.
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { paths } from "@/lib/paths";

function Marker() {
  const pathname = usePathname();
  if (pathname === paths.messages) return <span hidden data-focus-mode />;
  if (pathname === "/login" || pathname === "/register") return <span hidden data-auth-page />;
  return null;
}

export function FocusMode() {
  // usePathname() can suspend during prerender (same reason the bell wraps it).
  return (
    <Suspense fallback={null}>
      <Marker />
    </Suspense>
  );
}

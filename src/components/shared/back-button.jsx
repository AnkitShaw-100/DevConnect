"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { paths } from "@/lib/paths";

// Back to where you came from. A shared link opened in a new tab has nowhere to
// go back to, so there it goes home.
export function BackButton() {
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="icon-lg"
      className="-ml-2 rounded-full"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(paths.home))}
    >
      <ArrowLeft />
    </Button>
  );
}

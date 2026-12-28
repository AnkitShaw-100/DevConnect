"use client";

import { useRouter } from "next/navigation";
import { Feather } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useViewerAuth } from "@/components/providers/interactions-provider";
import { COMPOSE_HASH, focusComposer } from "@/lib/compose";
import { paths } from "@/lib/paths";

// The left panel's Post button: puts the cursor in the home composer, going
// there first from other pages. Logged out it opens the sign-up prompt.
export function ComposeButton() {
  const router = useRouter();
  const { authenticated, promptSignup } = useViewerAuth();

  function compose() {
    if (!authenticated) promptSignup("write a post");
    else if (!focusComposer()) router.push(`${paths.home}${COMPOSE_HASH}`);
  }

  return (
    <Button
      type="button"
      variant="brand"
      onClick={compose}
      aria-label="New post"
      title="New post"
      className="mt-2 size-11 shrink-0 rounded-full text-[15px] font-bold xl:w-full"
    >
      <Feather className="size-5 xl:hidden" aria-hidden="true" />
      <span className="hidden xl:inline">Post</span>
    </Button>
  );
}

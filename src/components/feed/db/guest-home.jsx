"use client";

// The logged-out home: same tabs and post box as the signed-in one. Posting
// opens the sign-up prompt (see DbCreatePost). `children` is the public feed.
import { useState } from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { DbCreatePost } from "./db-create-post";
import { FeedTabs } from "./feed-tabs";

export function GuestHome({ children }) {
  const [tab, setTab] = useState("forYou");
  return (
    <>
      <FeedTabs tab={tab} onSelect={setTab} />
      <DbCreatePost user={null} />
      <div hidden={tab !== "forYou"}>{children}</div>
      {tab === "following" && (
        <EmptyState
          icon={Users}
          title="Follow people you like"
          description="Create an account to follow developers and see their posts here."
        >
          <Link href="/register" className={cn(buttonVariants({ variant: "brand" }), "h-9 rounded-full px-5 font-bold")}>
            Create account
          </Link>
        </EmptyState>
      )}
    </>
  );
}

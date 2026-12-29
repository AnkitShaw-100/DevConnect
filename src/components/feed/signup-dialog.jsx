"use client";

// Sign-up prompt (Milestone 18). Shown when a logged-out visitor tries to
// interact with the public feed (like, reply, share, save, follow, post).
// Controlled by InteractionsProvider, which is the logged-out demo context.
import Link from "next/link";
import { OAuthButtons, OrDivider } from "@/components/auth/oauth-buttons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SignupDialog({ open, action, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Join DevConnect</DialogTitle>
          <DialogDescription>
            {action ? `Sign up to ${action}.` : "Sign up to join the conversation."} It&apos;s free
            and takes a minute.
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col gap-3">
          <OAuthButtons />
          <OrDivider />
          <Link
            href="/register"
            className={cn(buttonVariants({ variant: "brand" }), "h-11 w-full rounded-full text-[15px] font-bold")}
          >
            Create account
          </Link>
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "outline" }), "h-11 w-full rounded-full text-[15px] font-bold")}
          >
            Sign in
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}

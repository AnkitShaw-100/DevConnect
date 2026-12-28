"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NavItems } from "@/components/layout/nav-items";
import { SearchBar } from "@/components/layout/search-bar";

// Slide-out navigation for screens below the md breakpoint.
export function MobileNav() {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Open navigation menu"
          />
        }
      >
        <Menu className="size-5" />
      </SheetTrigger>
      <SheetContent side="left" className="w-72 gap-0 p-0">
        <SheetHeader className="border-b">
          <SheetTitle>DevConnect</SheetTitle>
          <SheetDescription>Navigate the community</SheetDescription>
        </SheetHeader>
        <div className="p-4">
          <SearchBar />
        </div>
        <nav aria-label="Mobile" className="px-3">
          <NavItems className="space-y-1" onNavigate={() => setOpen(false)} />
        </nav>
      </SheetContent>
    </Sheet>
  );
}

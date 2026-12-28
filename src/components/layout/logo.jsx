import Image from "next/image";
import { AppLink } from "@/components/shared/app-link";
import logo from "../../../public/logo.png";
import logoMark from "../../../public/logo-mark.png";

// Full logo on phones and wide screens; just the mark in the icon-only left
// panel (md to xl). The artwork's "Dev" is white, so it needs a dark surface.
// Imported, not linked by path, so replacing a file changes its URL and browsers
// never keep showing the old logo.
export function Logo() {
  return (
    <AppLink
      href="/"
      className="flex w-fit shrink-0 items-center rounded-full p-1 outline-none hover:opacity-90 focus-visible:ring-3 focus-visible:ring-ring xl:px-3 xl:py-2"
      aria-label="DevConnect home"
    >
      <Image
        src={logo}
        alt=""
        width={176}
        height={32}
        loading="eager"
        className="h-auto w-36 md:max-xl:hidden xl:w-44"
      />
      <Image
        src={logoMark}
        alt=""
        width={36}
        height={36}
        loading="eager"
        className="hidden size-9 md:max-xl:block"
      />
    </AppLink>
  );
}

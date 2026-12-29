import Image from "next/image";
import { AppLink } from "@/components/shared/app-link";
import logoMark from "../../../public/logo-mark-large.png";

// Full-screen frame for sign-up and sign-in: a big logo on the left (lg+), the
// form on the right. FocusMode hides the app's own columns on these pages.
export function AuthPage({ title, subtitle, children }) {
  return (
    <div className="mx-auto grid min-h-dvh w-full max-w-6xl items-center gap-12 px-6 py-10 lg:grid-cols-2 lg:px-10">
      <AppLink
        href="/"
        aria-label="DevConnect home"
        className="hidden justify-self-center rounded-[4.5rem] outline-none focus-visible:ring-3 focus-visible:ring-ring lg:block"
      >
        <Image src={logoMark} alt="" width={340} height={340} className="size-72 xl:size-85" />
      </AppLink>
      <div className="mx-auto w-full max-w-md lg:mx-0">
        <AppLink
          href="/"
          aria-label="DevConnect home"
          className="mb-8 block w-fit rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring lg:hidden"
        >
          <Image src={logoMark} alt="" width={48} height={48} loading="eager" className="size-12" />
        </AppLink>
        <h1 className="text-4xl leading-tight font-bold tracking-tight text-foreground sm:text-5xl">{title}</h1>
        {subtitle && <p className="mt-4 text-xl font-bold text-foreground sm:text-2xl">{subtitle}</p>}
        <div className="mt-8 max-w-sm">{children}</div>
      </div>
    </div>
  );
}

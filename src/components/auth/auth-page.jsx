import Image from "next/image";
import { AppLink } from "@/components/shared/app-link";
import logoMark from "../../../public/logo-mark-large.png";

// Full-screen frame for sign-up and sign-in: a small logo above one centred
// panel (no panel edges on phones). FocusMode hides the app's own columns here.
export function AuthPage({ title, subtitle, children, footer }) {
  return (
    <div className="flex min-h-dvh w-full flex-col items-center justify-center bg-radial-[at_50%_0%] from-brand/15 to-transparent to-60% px-4 py-10">
      <div className="w-full max-w-md sm:rounded-3xl sm:border sm:border-border sm:bg-card sm:p-10">
        <AppLink
          href="/"
          aria-label="DevConnect home"
          className="mx-auto block w-fit rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring"
        >
          <Image src={logoMark} alt="" width={48} height={48} loading="eager" className="size-12" />
        </AppLink>
        <h1 className="mt-5 text-center text-2xl font-bold tracking-tight text-foreground">{title}</h1>
        {subtitle && <p className="mt-1.5 text-center text-sm text-muted-foreground">{subtitle}</p>}
        <div className="mt-7">{children}</div>
      </div>
      {footer && <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>}
    </div>
  );
}

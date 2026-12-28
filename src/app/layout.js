import { Poppins, Geist_Mono, Noto_Color_Emoji } from "next/font/google";
import { AppShell } from "@/components/layout/app-shell";
import { InteractionsProvider } from "@/components/providers/interactions-provider";
import { siteUrl, siteName, siteDescription } from "@/lib/site";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Colour emoji that look the same on every OS (Windows' default emoji font
// is flat and outlined). Not preloaded: the browser fetches only the emoji
// ranges a page actually shows.
const notoEmoji = Noto_Color_Emoji({
  variable: "--font-emoji",
  subsets: ["emoji"],
  weight: "400",
  preload: false,
  display: "swap",
});

// Site-wide metadata (Milestone 13). `metadataBase` makes every relative URL
// (OG image, canonicals) absolute. The title `template` lets each page set only
// its own name — "Explore" renders as "Explore · DevConnect" — while the home
// page uses `default`. Open Graph + Twitter give link unfurls a title, blurb
// and a branded default image.
export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteName,
    template: `%s · ${siteName}`,
  },
  description: siteDescription,
  applicationName: siteName,
  openGraph: {
    type: "website",
    siteName,
    title: siteName,
    description: siteDescription,
    url: "/",
    images: [{ url: "/og-default.png", width: 1200, height: 630, alt: siteName }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteName,
    description: siteDescription,
    images: ["/og-default.png"],
  },
};

export default function RootLayout({ children }) {
  // Dark theme by default; the palette lives in globals.css (.dark).
  return (
    <html
      lang="en"
      className={`dark scheme-dark ${poppins.variable} ${geistMono.variable} ${notoEmoji.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-background">
        {/* The shell stays mounted across navigations; only `children` changes.
            The provider shares likes, follows, comments and new posts app-wide. */}
        <InteractionsProvider>
          <AppShell>{children}</AppShell>
        </InteractionsProvider>
      </body>
    </html>
  );
}

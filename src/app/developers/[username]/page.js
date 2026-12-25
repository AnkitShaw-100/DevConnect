import { notFound } from "next/navigation";
import { DeveloperProfilePage } from "@/components/pages/developer-profile-page";
import { JsonLd } from "@/components/shared/json-ld";
import { findDeveloperByParam, getAllDevelopers } from "@/lib/developers";
import { absoluteUrl, siteName } from "@/lib/site";
import { paths } from "@/lib/paths";

// Every known developer is prerendered at build time. Any other username is
// rendered on its first request, where it hits notFound() below.
export function generateStaticParams() {
  return getAllDevelopers().map(({ username }) => ({ username }));
}

// Per-profile SEO (Milestone 13): a real title, blurb and canonical for each
// developer, so a shared profile link unfurls with that person's details. The
// OG image stays the branded site default.
export async function generateMetadata({ params }) {
  const { username } = await params;
  const developer = findDeveloperByParam(username);
  if (!developer) return { title: "Developer not found" };

  const title = `${developer.name} (@${developer.username})`;
  const description = developer.bio || `${developer.name} — ${developer.role} on ${siteName}.`;
  const url = paths.developer(developer.username);

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      title,
      description,
      url,
      images: [{ url: "/og-default.png", width: 1200, height: 630, alt: siteName }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og-default.png"] },
  };
}

export default async function Page({ params }) {
  const { username } = await params;

  // The param comes from the URL: validate it before using it.
  const developer = findDeveloperByParam(username);
  if (!developer) notFound();

  // Person structured data so search engines understand whose profile this is.
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: developer.name,
    alternateName: `@${developer.username}`,
    jobTitle: developer.role,
    ...(developer.bio ? { description: developer.bio } : {}),
    ...(developer.location ? { homeLocation: developer.location } : {}),
    ...(developer.skills?.length ? { knowsAbout: developer.skills } : {}),
    url: absoluteUrl(paths.developer(developer.username)),
  };

  return (
    <>
      <JsonLd data={personLd} />
      <DeveloperProfilePage username={developer.username} />
    </>
  );
}

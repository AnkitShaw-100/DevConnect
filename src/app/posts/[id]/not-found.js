import { NotFoundPage } from "@/components/pages/not-found-page";

export const metadata = {
  title: "Post not found",
};

// In this segment, inside its loading.js boundary, for the same reason as the
// one for developers (React error #419).
export default function PostNotFound() {
  return (
    <NotFoundPage
      title="Post not found"
      heading="This post isn't here"
      description="It may have been deleted, or the link may be wrong."
    />
  );
}

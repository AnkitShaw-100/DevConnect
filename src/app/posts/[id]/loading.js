import { PostCardSkeleton } from "@/components/feed/post-card-skeleton";
import { PageHeader } from "@/components/shared/page-header";

export default function Loading() {
  return (
    <div>
      <PageHeader title="Post" back />
      <div role="status" aria-label="Loading post">
        <PostCardSkeleton />
      </div>
    </div>
  );
}

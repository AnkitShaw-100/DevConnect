import { CommentComposer } from "@/components/feed/comment-composer";
import { CommentRow, commentsBleed } from "@/components/feed/comment-row";
import { currentUser } from "@/data/current-user";
import { cn } from "@/lib/utils";

// Box + list. Rendered by PostActions (a Client Component), so it runs in
// the browser too; it has no hooks of its own.
export function CommentSection({ id, comments, onAdd }) {
  return (
    <section id={id} aria-label="Comments" className={cn(commentsBleed, "mt-1 border-t border-border")}>
      <CommentComposer
        label="Write a comment"
        placeholder="Write a comment"
        submitLabel="Comment"
        user={currentUser}
        autoFocus
        onSubmit={(content) => {
          onAdd(content);
          return "";
        }}
        className="border-b border-border px-4 py-3"
      />
      {comments.length > 0 ? (
        <ul>
          {comments.map((comment) => (
            <li key={comment.id} className="border-b border-border last:border-b-0">
              <CommentRow author={comment.author} time={comment.timestamp}>
                <p className="pb-1 text-sm break-words text-foreground">{comment.content}</p>
              </CommentRow>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">No comments yet. Start the conversation.</p>
      )}
    </section>
  );
}

// The "write a comment" pill under a post whose comments are closed. It opens
// the thread, whose text box then takes focus. No hooks: the caller owns state.
export function CommentPrompt({ onOpen }) {
  return (
    <div className="px-4 pb-4 sm:px-5">
      <button
        type="button"
        onClick={onOpen}
        className="h-10 w-full rounded-full bg-muted px-4 text-left text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"
      >
        Write your comment
      </button>
    </div>
  );
}

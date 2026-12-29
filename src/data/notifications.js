// What each notification type says, after the actor's name.
const MESSAGES = {
  FOLLOW: "started following you",
  LIKE: "reacted to your post",
  COMMENT: "commented on your post",
  REPLY: "replied to your comment",
  COMMENT_REACTION: "reacted to your comment",
};

export function notificationMessage(type) {
  return MESSAGES[type] ?? "sent you a notification";
}

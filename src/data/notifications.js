// What each notification type says, after the actor's name.
const MESSAGES = {
  FOLLOW: "started following you",
  LIKE: "liked your post",
  COMMENT: "commented on your post",
};

export function notificationMessage(type) {
  return MESSAGES[type] ?? "sent you a notification";
}

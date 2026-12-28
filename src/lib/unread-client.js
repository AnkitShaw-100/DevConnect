// Unread counts in the browser. Several controls show the same count (left
// panel, tab bar, top bar), so callers share one in-flight request, and anything
// that marks items read announces it so every badge updates at once.
const endpoints = {
  messages: "/api/messages/unread-count",
  notifications: "/api/notifications/unread-count",
};

const EVENT = "devconnect:read";
const inflight = new Map();

export function fetchUnread(kind) {
  if (!inflight.has(kind)) {
    const request = fetch(endpoints[kind], { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Request failed"))))
      .then((data) => Number(data?.count) || 0)
      .finally(() => {
        if (inflight.get(kind) === request) inflight.delete(kind);
      });
    inflight.set(kind, request);
  }
  return inflight.get(kind);
}

export function announceRead(kind) {
  inflight.delete(kind); // a request already under way may hold the old count
  window.dispatchEvent(new CustomEvent(EVENT, { detail: kind }));
}

export function onRead(kind, listener) {
  const handle = (event) => event.detail === kind && listener();
  window.addEventListener(EVENT, handle);
  return () => window.removeEventListener(EVENT, handle);
}

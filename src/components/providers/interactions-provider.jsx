"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";
import { usePathname } from "next/navigation";
import { bookmarkedPostIds } from "@/data/bookmarks";
import { SignupDialog } from "@/components/feed/signup-dialog";
import { fetchMe } from "@/lib/me-client";
import {
  createInitialState,
  interactionsReducer,
  selectComments,
  selectIsBookmarked,
  selectIsFollowing,
  selectLike,
} from "@/lib/interactions";

const InteractionsContext = createContext(null);

// Keeps `authenticated` current: read on mount, on tab focus and on every route
// change. The provider stays mounted when signing in or out navigates, so a
// single read at mount would leave it stale. Shares the in-flight /api/me
// request with the navbar island (see me-client). A child component because
// usePathname() can suspend while prerendering; suspending the provider itself
// would take the whole page with it.
function SessionWatcher({ onChange }) {
  const pathname = usePathname();
  useEffect(() => {
    let active = true;
    const refresh = () =>
      fetchMe()
        .then((data) => active && onChange(Boolean(data?.authenticated)))
        .catch(() => {});
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [onChange, pathname]);
  return null;
}

/**
 * Holds likes, follows, bookmarks, comments and new posts for the whole app.
 * It wraps the root layout, which stays mounted across navigations, so the
 * state is shared by every page. Server Components passed as `children`
 * stay Server Components. Nothing is saved: a full reload starts fresh.
 */
export function InteractionsProvider({ children }) {
  const [state, dispatch] = useReducer(
    interactionsReducer,
    { bookmarkedPostIds },
    createInitialState
  );
  // Screen-reader announcements ("Post deleted"). The nonce makes the same
  // message announce again when it repeats.
  const [announcement, setAnnouncement] = useState({ text: "", nonce: 0 });
  const announce = useCallback(
    (text) => setAnnouncement((current) => ({ text, nonce: current.nonce + 1 })),
    []
  );
  // Logged-out gating (Milestone 18): any interaction opens the sign-up prompt
  // instead of mutating local demo state. This provider is the logged-out
  // context (signed-in pages are DB-backed and don't use these hooks).
  const [signup, setSignup] = useState({ open: false, action: "" });
  const promptSignup = useCallback((action = "") => setSignup({ open: true, action }), []);

  // Whether the viewer is signed in. The static app shell (navbar, sidebars)
  // is shared with signed-in users via the M11 middleware rewrite, so demo
  // controls that live in the shell — e.g. the right-sidebar "Suggested
  // developers" follow — must behave correctly for them (real action), and
  // only prompt sign-up for logged-out visitors. `null` until the first fetch.
  const [authenticated, setAuthenticated] = useState(null);
  const value = useMemo(
    () => ({ state, dispatch, announce, promptSignup, authenticated }),
    [state, announce, promptSignup, authenticated]
  );

  // Marks the page as interactive once React has hydrated (clicks before
  // that are lost). End-to-end tests wait for this before interacting.
  useEffect(() => {
    document.documentElement.dataset.hydrated = "true";
  }, []);

  return (
    <InteractionsContext.Provider value={value}>
      <Suspense fallback={null}>
        <SessionWatcher onChange={setAuthenticated} />
      </Suspense>
      {children}
      {/* The region stays mounted; only its text changes, which screen
          readers announce reliably. */}
      <p role="status" aria-live="polite" className="sr-only" data-announcer="">
        <span key={announcement.nonce}>{announcement.text}</span>
      </p>
      <SignupDialog
        open={signup.open}
        action={signup.action}
        onOpenChange={(open) => setSignup((current) => ({ ...current, open }))}
      />
    </InteractionsContext.Provider>
  );
}

function useInteractions() {
  const context = useContext(InteractionsContext);
  if (!context) throw new Error("Wrap the app in <InteractionsProvider>.");
  return context;
}

// Announce a short message to screen readers (used by the demo post menu).
export function useAnnounce() {
  return useInteractions().announce;
}

// Open the sign-up prompt directly (e.g. a disabled composer that invites
// visitors to join). `action` fills in "Sign up to <action>."
export function useSignupPrompt() {
  return useInteractions().promptSignup;
}

// Viewer auth for shell controls shared with signed-in users (via the M11
// rewrite). `authenticated` is `null` until the first /api/me resolves.
export function useViewerAuth() {
  const { authenticated, promptSignup } = useInteractions();
  return { authenticated, promptSignup };
}

// The hooks below are used only by the logged-out demo feed. Their selectors
// still return the seed data so the feed renders normally, but every ACTION
// opens the sign-up prompt instead of mutating local state (Milestone 18).
export function useLike(postId, initialLiked, initialCount) {
  const { state, promptSignup } = useInteractions();
  const { liked, count } = selectLike(state, postId, initialLiked, initialCount);
  const toggle = useCallback(() => promptSignup("like posts"), [promptSignup]);
  return { liked, count, toggle };
}

export function useFollow(username) {
  const { state, promptSignup } = useInteractions();
  const toggle = useCallback(() => promptSignup("follow developers"), [promptSignup]);
  return { following: selectIsFollowing(state, username), toggle };
}

export function useBookmark(postId) {
  const { state, promptSignup } = useInteractions();
  const bookmarked = selectIsBookmarked(state, postId);
  const toggle = useCallback(() => promptSignup("save posts"), [promptSignup]);
  return { bookmarked, toggle };
}

export function useBookmarks() {
  const { state } = useInteractions();
  return state.bookmarks;
}

// Comments the post came with. Adding a reply prompts sign-up.
export function useComments(postId, initialComments) {
  const { state, promptSignup } = useInteractions();
  const comments = selectComments(state, postId, initialComments);
  const add = useCallback(() => promptSignup("reply"), [promptSignup]);
  return { comments, add };
}

// Posting / deleting prompt sign-up. `posts` stays empty (nothing is created).
export function useCreatedPosts() {
  const { state, promptSignup } = useInteractions();
  const create = useCallback(() => promptSignup("post"), [promptSignup]);
  const remove = useCallback(() => promptSignup("post"), [promptSignup]);
  return { posts: state.createdPosts, create, remove };
}

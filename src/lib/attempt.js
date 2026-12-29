// Await a server action that might not come back at all (offline, a timeout, a new
// version just deployed). Those throw, and a throw inside startTransition replaces
// the whole page with the error screen; this turns them into an ordinary
// { ok: false } result, like any other refused action.
export async function attempt(action) {
  try {
    return await action;
  } catch {
    return {
      ok: false,
      error: { code: "unreachable", message: "Couldn't reach DevConnect. Please try again." },
    };
  }
}

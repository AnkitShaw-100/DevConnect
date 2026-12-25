// Helpers for Route Handlers: consistent JSON responses and one place that
// turns thrown errors into the right HTTP status.
import { badRequest, toClientError } from "./errors.js";
import { logEvent } from "./logger.js";

export function json(data, init) {
  return Response.json(data, init);
}

// Wrap a handler so any thrown AppError / ZodError / Prisma error becomes a
// JSON error response with the correct status, instead of a 500 stack trace.
// Also the one place every route is timed and logged (Milestone 14): one
// structured line per request, with no body/credential contents.
export function handle(handler) {
  return async (request, context) => {
    const start = Date.now();
    let method = "?";
    let path = "?";
    try {
      method = request.method;
      path = new URL(request.url).pathname;
    } catch {
      // Non-standard request shape (tests): fall back to the defaults above.
    }
    try {
      const response = await handler(request, context);
      logEvent("request", { method, path, status: response.status, ms: Date.now() - start });
      return response;
    } catch (error) {
      // Next's own control-flow signals (redirect(), notFound(), and the
      // prerender bail-out triggered by reading request.url during build) are
      // thrown with a "NEXT_*" digest. They are not request errors — let Next
      // handle them instead of turning them into a 500.
      if (typeof error?.digest === "string" && error.digest.startsWith("NEXT_")) {
        throw error;
      }
      const { status, body } = toClientError(error);
      logEvent(status >= 500 ? "request_error" : "request", {
        method,
        path,
        status,
        code: body.error?.code,
        ms: Date.now() - start,
      });
      const headers = {};
      // A 429 tells the client when to retry; echo it as the standard header.
      const retryAfter = body.error?.details?.retryAfter;
      if (status === 429 && retryAfter) headers["Retry-After"] = String(retryAfter);
      return Response.json(body, { status, headers });
    }
  };
}

// Parse a JSON request body. Empty body -> {}. Malformed -> 400 (not 500).
export async function readJson(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw badRequest("Request body must be valid JSON.");
  }
}

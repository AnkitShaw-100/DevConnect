// A small typed error for the backend. Services throw these; route handlers
// and server actions turn them into HTTP responses / action results. Messages
// here are safe to show the client; internal details never leak (see
// toClientError).

export class AppError extends Error {
  constructor(message, { status = 400, code = "bad_request", details } = {}) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }
}

export const badRequest = (message, details) =>
  new AppError(message, { status: 400, code: "bad_request", details });
export const unauthorized = (message = "You must be signed in.") =>
  new AppError(message, { status: 401, code: "unauthorized" });
export const forbidden = (message = "You can't do that.") =>
  new AppError(message, { status: 403, code: "forbidden" });
export const notFound = (message = "Not found.") =>
  new AppError(message, { status: 404, code: "not_found" });
export const conflict = (message = "Already exists.") =>
  new AppError(message, { status: 409, code: "conflict" });
// 429: the caller has sent too many requests in the current window. The
// retryAfter (seconds) is echoed in a Retry-After header by the HTTP layer.
export const tooManyRequests = (retryAfter, message = "Too many requests. Please slow down.") =>
  new AppError(message, { status: 429, code: "rate_limited", details: { retryAfter } });

// Normalise any thrown value into a safe client shape: { status, body }.
// - AppError: trusted, passed through.
// - ZodError: 400 with per-field messages.
// - Prisma known errors (codes start with "P"): mapped to sensible statuses.
// - Anything else: a generic 500 (real error logged, not returned).
export function toClientError(error) {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message, ...(error.details && { details: error.details }) } },
    };
  }

  if (error?.name === "ZodError" && Array.isArray(error.issues)) {
    return {
      status: 400,
      body: { error: { code: "validation_error", message: "Invalid input.", details: fieldErrors(error) } },
    };
  }

  if (typeof error?.code === "string" && error.code.startsWith("P")) {
    if (error.code === "P2002") {
      return { status: 409, body: { error: { code: "conflict", message: "That already exists." } } };
    }
    if (error.code === "P2025") {
      return { status: 404, body: { error: { code: "not_found", message: "Not found." } } };
    }
  }

  // Unknown: log for the server operator, return nothing revealing.
  console.error(error);
  return { status: 500, body: { error: { code: "internal_error", message: "Something went wrong." } } };
}

// { fieldName: "message" } from a ZodError's issues.
export function fieldErrors(zodError) {
  const out = {};
  for (const issue of zodError.issues) {
    const key = issue.path[0] ?? "_";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

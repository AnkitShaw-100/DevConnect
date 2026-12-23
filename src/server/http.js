// Helpers for Route Handlers: consistent JSON responses and one place that
// turns thrown errors into the right HTTP status.
import { badRequest, toClientError } from "./errors.js";

export function json(data, init) {
  return Response.json(data, init);
}

// Wrap a handler so any thrown AppError / ZodError / Prisma error becomes a
// JSON error response with the correct status, instead of a 500 stack trace.
export function handle(handler) {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      const { status, body } = toClientError(error);
      return Response.json(body, { status });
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

// Lightweight structured logging (Milestone 14). One JSON line per event so a
// log drain (Vercel, etc.) can parse it, with zero external dependencies and
// nothing sent off-box. Never log request bodies, passwords or tokens — only
// coarse metadata (method, path, status, duration, a caller key).
//
//   logEvent("request", { method, path, status, ms })
//   logEvent("request_error", { method, path, status, code })
//   logEvent("rate_limited", { bucket, key })

export function logEvent(event, fields = {}) {
  const line = { t: new Date().toISOString(), event, ...fields };
  try {
    // A 5xx is an operator problem; surface it on stderr, everything else stdout.
    const sink = fields.status && fields.status >= 500 ? console.error : console.log;
    sink(JSON.stringify(line));
  } catch {
    // Logging must never throw into the request path.
  }
}

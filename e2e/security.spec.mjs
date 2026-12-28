// Security hardening e2e (Milestone 14). Runs logged OUT. Asserts the security
// response headers from next.config are present on real responses, and that the
// liveness probe answers. Rate limiting itself is covered by the integration
// tests (hammering an endpoint here would be slow and flaky).
import { test, expect } from "./fixtures.mjs";

test("security headers are sent on page responses", async ({ page }) => {
  const res = await page.request.get("/");
  expect(res.ok()).toBeTruthy();
  const headers = res.headers();

  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("geolocation=()");

  const csp = headers["content-security-policy"];
  expect(csp).toBeTruthy();
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
  // Allowed for `next dev` only.
  expect(csp).not.toContain("unsafe-eval");
});

test("health endpoint reports ok", async ({ page }) => {
  const res = await page.request.get("/api/health");
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  expect(body.status).toBe("ok");
  expect(typeof body.uptime).toBe("number");
});

// Post-deploy smoke test (Milestone 16). Hits the critical public surface of a
// running deployment and fails (exit 1) if anything is wrong. Run it against a
// fresh deploy before calling the release good:
//
//   npm run smoke -- https://<your-app>.vercel.app
//   (no arg -> http://localhost:3000; or set SMOKE_URL)
//
// Pure Node fetch, no dependencies. It only READS public endpoints, so it is
// safe to run against production.

const base = (process.argv[2] || process.env.SMOKE_URL || "http://localhost:3000").replace(/\/+$/, "");

let failures = 0;
function pass(name) {
  console.log(`  ok  ${name}`);
}
function fail(name, detail) {
  failures++;
  console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function get(path, { json = false } = {}) {
  const res = await fetch(`${base}${path}`, { redirect: "manual" });
  const body = json ? await res.json().catch(() => null) : await res.text();
  return { res, body };
}

async function check(name, fn) {
  try {
    await fn();
  } catch (err) {
    fail(name, err?.message ?? String(err));
  }
}

async function main() {
  console.log(`Smoke test against ${base}\n`);

  await check("home page renders with security headers", async () => {
    const { res, body } = await get("/");
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    if (!body.includes("DevConnect")) throw new Error("body missing 'DevConnect'");
    if (res.headers.get("x-content-type-options") !== "nosniff")
      throw new Error("missing X-Content-Type-Options: nosniff");
    if (!res.headers.get("content-security-policy")) throw new Error("missing Content-Security-Policy");
    pass("home page renders with security headers");
  });

  await check("liveness probe /api/health", async () => {
    const { res, body } = await get("/api/health", { json: true });
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    if (body?.status !== "ok") throw new Error(`status field: ${JSON.stringify(body)}`);
    pass("liveness probe /api/health");
  });

  await check("database probe /api/health/db", async () => {
    const { res, body } = await get("/api/health/db", { json: true });
    if (res.status !== 200) throw new Error(`status ${res.status} (DB unreachable?)`);
    if (body?.ok !== true) throw new Error(`ok field: ${JSON.stringify(body)}`);
    pass(`database probe /api/health/db (users=${body?.counts?.users ?? "?"})`);
  });

  await check("robots.txt advertises the sitemap", async () => {
    const { res, body } = await get("/robots.txt");
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    if (!/Sitemap:/i.test(body)) throw new Error("no Sitemap: line");
    pass("robots.txt advertises the sitemap");
  });

  await check("sitemap.xml is a urlset", async () => {
    const { res, body } = await get("/sitemap.xml");
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    if (!body.includes("<urlset")) throw new Error("not a <urlset>");
    pass("sitemap.xml is a urlset");
  });

  await check("login page renders", async () => {
    const { res } = await get("/login");
    if (res.status !== 200) throw new Error(`status ${res.status}`);
    pass("login page renders");
  });

  console.log("");
  if (failures > 0) {
    console.error(`Smoke test FAILED: ${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("Smoke test passed.");
}

main().catch((err) => {
  console.error("Smoke test crashed:", err);
  process.exit(1);
});

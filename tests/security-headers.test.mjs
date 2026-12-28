import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants.js";
import nextConfig from "../next.config.mjs";

async function csp(phase) {
  const [{ headers }] = await nextConfig(phase).headers();
  return headers.find(({ key }) => key === "Content-Security-Policy").value;
}

test("eval is blocked in builds and on the live site", async () => {
  for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER, undefined]) {
    assert.doesNotMatch(await csp(phase), /unsafe-eval/, String(phase));
  }
});

test("development differs from the live policy only by allowing eval", async () => {
  const dev = await csp(PHASE_DEVELOPMENT_SERVER);
  assert.match(dev, /script-src [^;]*'unsafe-eval'/);
  assert.equal(dev.replace(" 'unsafe-eval'", ""), await csp(PHASE_PRODUCTION_SERVER));
});

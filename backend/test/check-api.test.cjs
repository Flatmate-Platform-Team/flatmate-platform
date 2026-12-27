const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseApiOrigin, checkApi } = require("../../scripts/check-api.cjs");

test("API check accepts only an origin without credentials or extra URL parts", () => {
  assert.equal(parseApiOrigin(), "http://localhost:4000");
  assert.equal(parseApiOrigin("http://192.168.1.20:4000/"), "http://192.168.1.20:4000");
  for (const value of [
    "file:///tmp/api",
    "http://example.test/path",
    "http://example.test/?query=1",
    "http://example.test/#section",
    "http://user:password@example.test",
  ]) {
    assert.throws(() => parseApiOrigin(value));
  }
});

test("API check reports healthy and unavailable database responses", async () => {
  const calls = [];
  const results = await checkApi("http://localhost:4000", async (url) => {
    calls.push(url);
    return { ok: url.endsWith("/live"), status: url.endsWith("/live") ? 200 : 503 };
  });
  assert.deepEqual(calls, [
    "http://localhost:4000/health/live",
    "http://localhost:4000/health/ready",
  ]);
  assert.equal(results[0].passed, true);
  assert.equal(results[1].passed, false);
  assert.match(results[1].detail, /503/);
});

test("API check skips readiness when the API cannot be reached", async () => {
  let calls = 0;
  const results = await checkApi("http://localhost:4000", async () => {
    calls++;
    throw new Error("Connection failed");
  });
  assert.equal(calls, 1);
  assert.equal(results[0].passed, false);
  assert.match(results[1].detail, /Skipped/);
});

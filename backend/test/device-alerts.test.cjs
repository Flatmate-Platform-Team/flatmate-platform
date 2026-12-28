const { test } = require("node:test");
const assert = require("node:assert/strict");
const { alertAddress, alertPayload, DeviceAlerts } = require("../dist/moments/device-alerts.js");
test("device alerts allow opt out and send only generic content", () => {
  assert.equal(alertAddress(null), null);
  assert.throws(() => alertAddress("invalid"));
  const payload = alertPayload("test", "messages");
  assert.equal(payload.body, "You have a new message.");
  assert.deepEqual(payload.data, { destination: "messages" });
});
test("device alerts remove retired destinations after a simulated delivery", async (t) => {
  let removed;
  const db = {
    session: {
      findMany: async () => [{ pushAddress: "test" }],
      updateMany: async (input) => (removed = input.where),
    },
  };
  t.mock.method(global, "fetch", async () => ({
    ok: true,
    json: async () => ({ data: [{ details: { error: "DeviceNotRegistered" } }] }),
  }));
  await new DeviceAlerts(db).send("member", "notifications");
  assert.deepEqual(removed, { userId: "member", pushAddress: { in: ["test"] } });
});

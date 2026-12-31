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

test("mobile opt-in, transfer, simulated delivery and opt-out use only the current session", async (t) => {
  const { DeviceController } = require("../dist/moments/device-alerts.js");
  const address = "ExpoPushToken[device_123]";
  const current = { id: "new", pushAddress: null };
  const old = { id: "old", pushAddress: address };
  const req = { headers: { authorization: "Bearer demo" } };
  const auth = {
    activeSession: async (token) => {
      assert.equal(token, "demo");
      return current;
    },
  };
  const db = {
    $transaction: async (callback) => callback(db),
    session: {
      updateMany: async ({ where, data }) => {
        assert.equal(where.pushAddress, address);
        Object.assign(old, data);
      },
      update: async ({ where, data }) => {
        assert.equal(where.id, current.id);
        Object.assign(current, data);
      },
      findMany: async ({ where }) => {
        assert.equal(where.userId, "member");
        assert.ok(where.expiresAt.gt instanceof Date);
        return [current, current, old];
      },
    },
  };
  const controller = new DeviceController(auth, db);
  const alerts = new DeviceAlerts(db);
  let calls = 0;
  t.mock.method(global, "fetch", async (url, options) => {
    calls++;
    assert.equal(url, "https://exp.host/--/api/v2/push/send");
    assert.deepEqual(JSON.parse(options.body), [alertPayload(address, "messages")]);
    return { ok: true, json: async () => ({ data: [{ status: "ok", id: "mock-ticket" }] }) };
  });
  assert.equal((await controller.status(req)).enabled, false);
  await assert.rejects(controller.update(req, { address: "bad" }));
  assert.equal((await controller.update(req, { address })).enabled, true);
  assert.equal(old.pushAddress, null);
  await alerts.send("member", "messages");
  assert.equal(calls, 1);
  assert.equal((await controller.update(req, { address: null })).enabled, false);
  await alerts.send("member", "notifications");
  assert.equal(calls, 1);
});

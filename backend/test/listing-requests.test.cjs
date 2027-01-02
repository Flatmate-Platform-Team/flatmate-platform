require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ListingRequestsController } = require("../dist/listings/listing-requests.controller");
test("only a match can request a published home, retries send one chat and alert", async () => {
  let actor = "guest",
    available = true,
    connected = true;
  const messages = new Map(),
    alerts = [];
  const auth = { getUserFromRequest: async () => ({ id: actor }) };
  const db = {
    listing: {
      findFirst: async ({ where }) => {
        assert.equal(where.status, "ACTIVE");
        assert.deepEqual(where.reviewStatus.in, ["APPROVED", "LEGACY"]);
        assert.equal(where.owner.blocksSent.none.blockedUserId, actor);
        assert.equal(where.owner.blocksReceived.none.blockerId, actor);
        return available
          ? { ownerId: "host", title: "Room by the park", city: "Delhi", monthlyRent: 12500 }
          : null;
      },
    },
    match: {
      findFirst: async ({ where }) => {
        assert.deepEqual(where.OR, [
          { firstUserId: actor, secondUserId: "host" },
          { firstUserId: "host", secondUserId: actor },
        ]);
        return connected ? { id: "pair" } : null;
      },
    },
    message: {
      findUnique: async ({ where }) => messages.get(where.id),
      createMany: async ({ data: [msg], skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        if (messages.has(msg.id)) return { count: 0 };
        messages.set(msg.id, msg);
        return { count: 1 };
      },
    },
  };
  const api = new ListingRequestsController(
    auth,
    db,
    { consume: async () => {} },
    { send: async (to) => alerts.push(to) },
  );
  const req = { headers: {} };
  assert.deepEqual(await api.status(req, "listing"), { matchId: "pair", sent: false });
  await Promise.all([api.request(req, "listing"), api.request(req, "listing")]);
  assert.equal(messages.size, 1);
  const [msg] = messages.values();
  assert.equal(msg.senderId, "guest");
  assert.equal(msg.matchId, "pair");
  assert.match(msg.body, /Room by the park/);
  assert.deepEqual(alerts, ["host"]);
  assert.equal((await api.status(req, "listing")).sent, true);
  actor = "host";
  await assert.rejects(api.request(req, "listing"), /current match/);
  actor = "guest";
  connected = false;
  await assert.rejects(api.request(req, "listing"), /current match/);
  connected = true;
  available = false;
  await assert.rejects(api.request(req, "listing"), /current match/);
});

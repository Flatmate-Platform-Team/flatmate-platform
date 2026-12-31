const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DiscoveryController } = require("../dist/discovery/discovery.controller.js");
const profile = { city: "Pune", budgetMin: 9000, budgetMax: 14000, preferences: { sleep: 1 } };
function dashboard(people) {
  const auth = { getUserFromRequest: async () => ({ id: "me", displayName: "Sam" }) };
  const prisma = {
    profile: { findUnique: async () => profile },
    user: {
      count: async ({ where }) => {
        assert.equal(where.id.not, "me");
        assert.deepEqual(where.passesReceived, { none: { fromUserId: "me" } });
        assert.deepEqual(where.blocksSent, { none: { blockedUserId: "me" } });
        assert.deepEqual(where.blocksReceived, { none: { blockerId: "me" } });
        return 87;
      },
      findMany: async () => people,
    },
    listing: {
      count: async ({ where }) => {
        assert.equal(where.status, "ACTIVE");
        assert.deepEqual(where.reviewStatus.in, ["APPROVED", "LEGACY"]);
        return 25;
      },
      findMany: async ({ select }) => {
        assert.equal(select.savedBy.where.userId, "me");
        return [
          { id: "one", savedBy: [{ listingId: "one" }] },
          { id: "two", savedBy: [] },
        ];
      },
    },
  };
  return new DiscoveryController(auth, prisma).dashboard({ headers: {} });
}
test("dashboard counts all visible records and returns personal saves and the strongest comparison", async () => {
  const data = await dashboard([
    { id: "a", profile: { ...profile, city: "Goa" } },
    { id: "b", displayName: "Ari", profile },
  ]);
  assert.equal(data.total, 25);
  assert.equal(data.flatmates, 87);
  assert.deepEqual(data.listings, [
    { id: "one", saved: true },
    { id: "two", saved: false },
  ]);
  assert.deepEqual(data.best, { id: "b", displayName: "Ari", aligned: 3, compared: 3, score: 100 });
});
test("dashboard withholds suggestions when there are fewer than three comparisons", async () => {
  assert.equal((await dashboard([{ id: "a", profile: { city: "Pune" } }])).best, null);
  assert.equal((await dashboard([])).best, null);
});

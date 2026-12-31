require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { ProfilesController } = require("../dist/profiles/profiles.controller.js");
async function summary(providers, reviews, proofs = []) {
  const api = new ProfilesController(
    { getUserFromRequest: async () => ({ id: "member" }) },
    {
      $queryRaw: async () => proofs,
      oAuthIdentity: {
        findMany: async ({ where }) => {
          assert.deepEqual(where, { userId: "member" });
          return providers.map((provider) => ({ provider }));
        },
      },
      listing: {
        groupBy: async ({ where }) => {
          assert.deepEqual(where, { ownerId: "member", status: "ACTIVE" });
          return reviews.map(([reviewStatus, total]) => ({
            reviewStatus,
            _count: { _all: total },
          }));
        },
      },
    },
  );
  return api.getVerification({ headers: {} });
}
test("review counts stay distinct from property ownership and email verification", async () => {
  const result = await summary(
    ["FACEBOOK"],
    [
      ["APPROVED", 2],
      ["REJECTED", 1],
      ["LEGACY", 3],
    ],
  );
  assert.deepEqual(result.listings.reviews, { APPROVED: 2, REJECTED: 1, LEGACY: 3, PENDING: 0 });
  assert.equal(result.listings.status, "PENDING_PROVIDER");
  assert.equal(result.email.status, "NOT_VERIFIED");
});
test("verified social email does not imply a phone or identity check", async () => {
  const result = await summary(["GOOGLE", "APPLE"], []);
  assert.equal(result.email.status, "VERIFIED");
  assert.equal(result.phone.status, "NOT_VERIFIED");
  assert.equal(result.identity.status, "PENDING_PROVIDER");
  assert.deepEqual(Object.values(result.listings.reviews), [0, 0, 0, 0]);
});

test("direct proofs count without a social identity", async () => {
  const summaryResult = await summary([], [], [{ emailAt: new Date(), phoneAt: new Date() }]);
  assert.equal(summaryResult.email.status, "VERIFIED");
  assert.equal(summaryResult.phone.status, "VERIFIED");
});

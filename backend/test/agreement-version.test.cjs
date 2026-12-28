const { test } = require("node:test");
const assert = require("node:assert/strict");
const { HouseholdFeaturesController } = require("../dist/moments/household-features.controller.js");
test("acknowledgements require the exact agreement reviewed", async () => {
  const current = { id: "terms", updatedAt: new Date() };
  let writes = 0;
  const db = {
    householdMember: { findUnique: async () => ({ status: "ACTIVE" }) },
    $transaction: async (fn) =>
      fn({
        $queryRaw: async () => [current],
        householdAgreementAcknowledgement: { upsert: async () => ++writes },
      }),
  };
  const controller = new HouseholdFeaturesController(
    { getUserFromRequest: async () => ({ id: "me" }) },
    db,
  );
  const submit = (body) => controller.acknowledgeAgreement({ headers: {} }, "home", body);
  await assert.rejects(submit({ id: "terms", updatedAt: "old" }), /Agreement changed/);
  await assert.rejects(submit(undefined), /Agreement changed/);
  assert.equal(writes, 0);
  await submit({ id: "terms", updatedAt: current.updatedAt.toISOString() });
  assert.equal(writes, 1);
});

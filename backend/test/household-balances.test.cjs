const { test } = require("node:test");
const assert = require("node:assert/strict");
const { householdBalances } = require("../dist/moments/household-balances.js");

const members = [
  { userId: "a", user: { displayName: "A" } },
  { userId: "b", user: { displayName: "B" } },
  { userId: "c", user: { displayName: "C" } },
];

test("equal shares distribute whole-rupee remainders deterministically", () => {
  const result = householdBalances(members, [{ paidById: "a", amount: 100 }], []);
  assert.equal(result.total, 100);
  assert.deepEqual(
    result.balances.map((item) => item.share),
    [34, 33, 33],
  );
  assert.deepEqual(
    result.balances.map((item) => item.net),
    [66, -33, -33],
  );
});

test("only confirmed repayments adjust balances without changing expenses", () => {
  const repayment = { fromUserId: "b", toUserId: "a", amount: 20, confirmedAt: null };
  const expenses = [{ paidById: "a", amount: 100 }];
  const pending = householdBalances(members, expenses, [repayment]);
  assert.deepEqual(
    pending.balances.map((item) => item.net),
    [66, -33, -33],
  );
  const confirmed = householdBalances(members, expenses, [
    { ...repayment, confirmedAt: new Date() },
  ]);
  assert.equal(confirmed.total, 100);
  assert.deepEqual(
    confirmed.balances.map((item) => item.net),
    [46, -13, -33],
  );
});

test("empty households have no balances", () => {
  assert.deepEqual(householdBalances([], [], []), { total: 0, balances: [] });
});

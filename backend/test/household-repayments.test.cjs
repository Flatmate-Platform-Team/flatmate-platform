const { test } = require("node:test");
const assert = require("node:assert/strict");
const { HouseholdFeaturesController } = require("../dist/moments/household-features.controller.js");

function fixture() {
  const members = ["a", "b"].map((userId) => ({
    userId,
    status: "ACTIVE",
    user: { displayName: userId },
    household: { id: "home", creatorId: "a" },
  }));
  const repayments = [];
  const db = {
    householdMember: {
      findUnique: async ({ where }) =>
        members.find((m) => m.userId === where.householdId_userId.userId),
      findMany: async () => members,
    },
    householdExpense: { findMany: async () => [{ paidById: "a", amount: 100 }] },
    householdRepayment: {
      findMany: async () => repayments,
      create: async ({ data }) => {
        const item = { ...data, id: "payment", confirmedAt: null };
        repayments.push(item);
        return item;
      },
      update: async ({ where, data }) =>
        Object.assign(
          repayments.find((p) => p.id === where.id),
          data,
        ),
      deleteMany: async ({ where }) => {
        const index = repayments.findIndex(
          (p) => p.id === where.id && p.fromUserId === where.fromUserId && !p.confirmedAt,
        );
        if (index < 0) return { count: 0 };
        repayments.splice(index, 1);
        return { count: 1 };
      },
    },
    $transaction: async (run) => run(db),
  };
  const auth = { getUserFromRequest: async (_cookie, id) => ({ id }) };
  const controller = new HouseholdFeaturesController(auth, db);
  const request = (id) => ({ headers: { authorization: id } });
  return { controller, request, repayments };
}

test("repayment requires recipient confirmation and cannot be confirmed twice", async () => {
  const { controller, request, repayments } = fixture();
  await controller.recordRepayment(request("b"), "home", { toUserId: "a", amount: 30 });
  assert.equal(repayments[0].confirmedAt, null);
  await assert.rejects(controller.confirmRepayment(request("b"), "home", "payment"));
  await controller.confirmRepayment(request("a"), "home", "payment");
  assert.ok(repayments[0].confirmedAt instanceof Date);
  await assert.rejects(controller.confirmRepayment(request("a"), "home", "payment"));
});

test("invalid, duplicate and excessive repayments are rejected; sender can cancel", async () => {
  const { controller, request, repayments } = fixture();
  await assert.rejects(
    controller.recordRepayment(request("b"), "home", { toUserId: "a", amount: 51 }),
  );
  await assert.rejects(
    controller.recordRepayment(request("b"), "home", { toUserId: "b", amount: 1 }),
  );
  await controller.recordRepayment(request("b"), "home", { toUserId: "a", amount: 20 });
  await assert.rejects(
    controller.recordRepayment(request("b"), "home", { toUserId: "a", amount: 20 }),
  );
  await assert.rejects(controller.cancelRepayment(request("a"), "home", "payment"));
  await controller.cancelRepayment(request("b"), "home", "payment");
  assert.equal(repayments.length, 0);
});

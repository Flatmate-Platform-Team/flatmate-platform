require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID, randomBytes } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { AccountController } = require("../dist/auth/account.controller");
const { AuthService } = require("../dist/auth/auth.service");
const { AccountRemoval } = require("../dist/auth/account-removal");
const { AuthRateLimitService } = require("../dist/auth/auth-rate-limit.service");
const { CodeDelivery } = require("../dist/auth/code-delivery");

test("local PostgreSQL: codes, reset, shared limits, revocation and verified deletion", async () => {
  const connection = process.env.FLATMATE_TEST_DATABASE_URL;
  const url = new URL(connection);
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      /^\/flatmate_test_[a-z0-9_]+$/.test(url.pathname),
  );
  const db = new PrismaClient({ datasourceUrl: connection });
  const auth = new AuthService(db);
  const limits = new AuthRateLimitService(db);
  const delivery = new CodeDelivery();
  const original = process.env.ACCOUNT_CODE_SECRET;
  process.env.ACCOUNT_CODE_SECRET = randomBytes(32).toString("hex");
  delivery.ready = () => true;
  const sent = {};
  delivery.send = async (purpose, to, code) => {
    sent[purpose] = code;
  };
  const api = new AccountController(db, auth, limits, delivery, new AccountRemoval(db, {}), {
    disconnectAccount() {},
  });
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  const req = { headers: {}, ip: randomUUID(), is: () => true };
  const res = { clearCookie() {} };
  const phone = "+1" + Math.floor(1000000000 + Math.random() * 8999999999);
  const reset = { purpose: "reset", email };
  const sms = { purpose: "phone", phone };
  const del = { purpose: "delete", confirmation: "DELETE" };
  const ids = [];
  try {
    await auth.register({ email, password, displayName: "Test Member" });
    const { user, token } = await auth.login({ email, password });
    ids.push(user.id);
    req.headers.authorization = "Bearer " + token;
    const nonexistent = await api.request(req, { ...reset, email: randomUUID() + "@example.test" });
    const existing = await api.request(req, reset);
    assert.deepEqual(existing, nonexistent);
    assert.match(sent.reset, /^\d{8}$/);
    const changed = { ...reset, password: randomUUID(), code: sent.reset };
    await assert.rejects(
      api.confirm(req, { ...changed, code: "00000000" }, res),
      /Invalid or expired/,
    );
    const results = await Promise.allSettled([
      api.confirm(req, changed, res),
      api.confirm(req, changed, res),
    ]);
    assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
    await assert.rejects(auth.getUserFromToken(token), /expired/);
    await assert.rejects(auth.login({ email, password }), /incorrect/);
    req.headers.authorization = "Bearer " + (await auth.login(changed)).token;
    const wrongNumber = {
      ...sms,
      phone: "+4420" + String(Math.floor(Math.random() * 89999999 + 10000000)),
    };
    await api.request(req, wrongNumber);
    for (let i = 0; i < 5; i++)
      await assert.rejects(
        api.confirm(req, { ...wrongNumber, code: "00000000" }, res),
        /Invalid or expired/,
      );
    await assert.rejects(
      api.confirm(req, { ...wrongNumber, code: sent.phone }, res),
      /Invalid or expired/,
    );
    await api.request(req, sms);
    await assert.rejects(
      api.confirm(req, { ...sms, phone: "+14155550100", code: sent.phone }, res),
      /Invalid or expired/,
    );
    await api.confirm(req, { ...sms, code: sent.phone }, res);
    const [proof] = await db.$queryRaw`SELECT * FROM "AccountProof" WHERE "userId"=${user.id}`;
    assert.ok(proof.emailAt && proof.phoneAt && proof.phoneHash !== phone);
    const scope = randomUUID();
    const policy = { scope, ip: req.ip, ipLimit: 1 };
    await limits.consume(policy);
    await assert.rejects(
      new AuthRateLimitService(db).consume(policy),
      (e) => e.getStatus() === 429,
    );
    // Use a separate test identity for deletion so the recovery cooldown remains in force.
    const other = await db.user.create({
      data: { email: randomUUID() + "@example.test", displayName: "Test Owner" },
    });
    ids.push(other.id);
    const ownerToken = await auth.createSession(other.id);
    req.headers.authorization = "Bearer " + ownerToken;
    const home = await db.household.create({
      data: {
        name: "Shared test",
        creatorId: other.id,
        members: { create: { userId: user.id, invitedById: other.id, status: "ACTIVE" } },
      },
    });
    const expense = await db.householdExpense.create({
      data: {
        householdId: home.id,
        enteredById: other.id,
        paidById: other.id,
        amount: 550,
        title: "Test supplies",
      },
    });
    await api.request(req, del);
    await assert.rejects(
      api.confirm(req, { ...del, code: sent.delete, confirmation: "" }, res),
      /DELETE/,
    );
    await api.confirm(req, { ...del, code: sent.delete }, res);
    const preserved = await db.householdExpense.findUnique({
      where: { id: expense.id },
      include: { enteredBy: true },
    });
    assert.equal(preserved.amount, 550);
    assert.equal(preserved.enteredBy.status, "SUSPENDED");
    ids.push(preserved.enteredBy.id);
    assert.equal(await db.user.findUnique({ where: { id: other.id } }), null);
    assert.equal((await db.household.findUnique({ where: { id: home.id } })).creatorId, user.id);
    await assert.rejects(auth.getUserFromToken(ownerToken), /expired/);
    req.headers.authorization = "Bearer " + (await auth.login(changed)).token;
    await assert.rejects(api.request(req, { purpose: "email" }), (e) => e.getStatus() === 429);
    await db.$executeRaw`INSERT INTO "AccountChallenge" ("userId","purpose","digest","expiresAt") VALUES (${user.id},'email','invalid',now()-interval '1 day')`;
    await assert.rejects(
      api.confirm(req, { purpose: "email", code: "12345678" }, res),
      /Invalid or expired/,
    );
    await limits.expire();
    const verify = await db.user.create({
      data: { email: randomUUID() + "@example.test", displayName: "Test Verification" },
    });
    ids.push(verify.id);
    req.headers = { cookie: "flatmate_session=" + (await auth.createSession(verify.id)) };
    await api.request(req, { purpose: "email" });
    await api.confirm(req, { purpose: "email", code: sent.email }, res);
    const [result] =
      await db.$queryRaw`SELECT "emailAt" FROM "AccountProof" WHERE "userId"=${verify.id}`;
    assert.ok(result.emailAt);
  } finally {
    if (original === undefined) delete process.env.ACCOUNT_CODE_SECRET;
    else process.env.ACCOUNT_CODE_SECRET = original;
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});

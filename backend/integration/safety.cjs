require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { SafetyController } = require("../dist/admin/safety.controller");
const { AuthService } = require("../dist/auth/auth.service");
const { ListingsController } = require("../dist/listings/listings.controller");

test("moderation is admin-only, reversible, audited and invalidates sessions", async () => {
  const url = new URL(process.env.FLATMATE_TEST_DATABASE_URL);
  assert.ok(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      /^\/flatmate_test_[a-z0-9_]+$/.test(url.pathname),
  );
  const db = new PrismaClient({ datasourceUrl: url.href });
  const auth = new AuthService(db);
  const disconnected = [];
  const api = new SafetyController(auth, db, { disconnectAccount: (id) => disconnected.push(id) });
  const listings = new ListingsController(auth, db);
  const ids = [];
  const bio = randomUUID() + " and a long shared profile description for a synthetic test.";
  async function create(role, copy) {
    const user = await db.user.create({
      data: {
        email: randomUUID() + "@example.test",
        displayName: "Test " + role,
        role,
        profile: { create: { bio: copy } },
      },
    });
    ids.push(user.id);
    const token = await auth.createSession(user.id);
    return {
      user,
      token,
      req: { headers: { cookie: "flatmate_session=" + token }, is: () => true },
    };
  }
  try {
    const admin = await create("ADMIN", bio);
    const member = await create("USER", bio);
    const peer = await create("USER", bio.toUpperCase());
    await assert.rejects(api.queue(member.req), (e) => e.getStatus() === 403);
    const change = { action: "SUSPEND", reason: "Documented test evidence", revision: 0 };
    await assert.rejects(
      api.decide(member.req, peer.user.id, change),
      (e) => e.getStatus() === 403,
    );
    await assert.rejects(
      api.decide(admin.req, admin.user.id, change),
      (e) => e.getStatus() === 403,
    );
    await assert.rejects(
      api.decide(admin.req, member.user.id, { ...change, reason: "" }),
      (e) => e.getStatus() === 400,
    );
    await db.userReport.create({
      data: { reporterId: peer.user.id, targetId: member.user.id, reason: "Test report" },
    });
    const listing = await db.listing.create({
      data: {
        ownerId: member.user.id,
        title: "Test",
        description: "Test",
        city: "Pune",
        monthlyRent: 18000,
        bedrooms: 1,
        availableFrom: new Date(),
        reviewStatus: "APPROVED",
      },
    });
    const row = async () => (await api.queue(admin.req, "0", member.user.id)).members[0];
    const first = await row();
    assert.equal(first.copies, 1);
    assert.equal(first.reports, 1);
    assert.equal(first.status, "PENDING");
    await listings.detail(listing.id);
    await api.decide(admin.req, member.user.id, change);
    assert.deepEqual(disconnected, [member.user.id]);
    await assert.rejects(auth.getUserFromToken(member.token));
    await assert.rejects(listings.detail(listing.id), (e) => e.getStatus() === 404);
    const suspended = await row();
    assert.equal(suspended.status, "SUSPENDED");
    assert.equal(suspended.reason, change.reason);
    await assert.rejects(
      api.decide(admin.req, member.user.id, { ...change, action: "RESTORE" }),
      (e) => e.getStatus() === 409,
    );
    await api.decide(admin.req, member.user.id, {
      ...change,
      action: "RESTORE",
      revision: suspended.revision,
    });
    assert.equal((await row()).status, "PENDING");
    await listings.detail(listing.id);
    await assert.rejects(auth.getUserFromToken(member.token));
  } finally {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
});

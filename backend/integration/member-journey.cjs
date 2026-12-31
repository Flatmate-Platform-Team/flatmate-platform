require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const { PrismaClient } = require("@prisma/client");
const { ProfilesController } = require("../dist/profiles/profiles.controller.js");
const { DiscoveryController } = require("../dist/discovery/discovery.controller.js");
const { HouseholdsController } = require("../dist/moments/households.controller.js");
const { HouseholdFeaturesController } = require("../dist/moments/household-features.controller.js");
const { MomentsService } = require("../dist/moments/moments.service.js");
const { MessagesController } = require("../dist/messages/messages.controller.js");
const { AuthController } = require("../dist/auth/auth.controller.js");
const { AuthService } = require("../dist/auth/auth.service.js");
const { AuthRateLimitService } = require("../dist/auth/auth-rate-limit.service.js");
const { OAuthService } = require("../dist/auth/oauth.service.js");
const { PrismaService } = require("../dist/prisma/prisma.service.js");

test("registration, profiles, discovery, matching and messaging persist in PostgreSQL", async () => {
  const connection = process.env.FLATMATE_TEST_DATABASE_URL;
  let url;
  try {
    url = new URL(connection);
  } catch {
    throw new Error("Set FLATMATE_TEST_DATABASE_URL to a dedicated local test database.");
  }
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/^\/flatmate_test_[a-z0-9_]+$/.test(url.pathname)
  ) {
    throw new Error("Use a local database named flatmate_test_ followed by a test identifier.");
  }
  const db = new PrismaClient({ datasourceUrl: connection });
  const run = randomUUID();
  const users = [0, 1].map((index) => ({
    displayName: index ? "Test Dev" : "Test Asha",
    email: `${run}.${index}@example.test`,
  }));
  const password = randomUUID() + randomUUID();
  const sessions = {};
  let app;
  try {
    class JourneyModule {}
    Module({
      controllers: [
        AuthController,
        ProfilesController,
        DiscoveryController,
        MessagesController,
        HouseholdsController,
        HouseholdFeaturesController,
      ],
      providers: [
        { provide: MomentsService, useValue: { notify: async () => {} } },
        { provide: PrismaService, useValue: db },
        AuthService,
        { provide: OAuthService, useValue: {} },
        { provide: AuthRateLimitService, useValue: { consume() {} } },
      ],
    })(JourneyModule);
    app = await NestFactory.create(JourneyModule, { logger: false });
    await app.listen(0, "127.0.0.1");
    const base = "http://127.0.0.1:" + app.getHttpServer().address().port;
    async function request(member, path, method = "GET", body) {
      const response = await fetch(base + path, {
        signal: AbortSignal.timeout(20000),
        method,
        headers: {
          ...(sessions[member] ? { authorization: "Bearer " + sessions[member] } : {}),
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.ok(response.ok, `${method} ${path} returned ${response.status}`);
      return response.json();
    }
    const ids = [];
    for (const [index, member] of ["first", "second"].entries()) {
      const user = users[index];
      await request(member, "/auth/register", "POST", { ...user, password });
      const login = await request(member, "/auth/mobile/login", "POST", {
        email: user.email,
        password,
      });
      sessions[member] = login.token;
      ids.push(login.user.id);
    }
    const preferences = {
      cleanliness: 0,
      sleep: 1,
      guests: 0,
      food: 1,
      noise: 0,
      personalSpace: 1,
    };
    for (const member of ["first", "second"]) {
      await request(member, "/profiles/me", "PATCH", {
        city: "Pune",
        budgetMin: 8000,
        budgetMax: 12000,
        preferences,
      });
    }
    const deck = await request("first", "/flatmates?city=Pune");
    assert.ok(deck.people.some((person) => person.id === ids[1]));
    const compatibility = await request("first", `/flatmates/${ids[1]}/compatibility`);
    assert.equal(compatibility.score, 100);
    assert.equal(compatibility.compared, 8);
    assert.equal((await request("first", `/flatmates/${ids[1]}/like`, "POST")).matched, false);
    const match = await request("second", `/flatmates/${ids[0]}/like`, "POST");
    assert.equal(match.matched, true);
    await request("second", `/messages/${match.matchId}`, "POST", { body: "Hello from the test" });
    assert.equal((await request("first", "/messages")).conversations[0].unreadCount, 1);
    const history = await request("first", `/messages/${match.matchId}`);
    assert.equal(history.messages[0].body, "Hello from the test");
    assert.equal((await request("first", "/messages")).conversations[0].unreadCount, 0);
    const photo = new FormData();
    const png = await require("sharp")({
      create: { width: 8, height: 8, channels: 3, background: "green" },
    })
      .png()
      .toBuffer();
    photo.append("photo", new Blob([png]), "flat.png");
    photo.append("body", "Kitchen");
    const path = "/messages/" + match.matchId;
    const uploaded = await fetch(base + path, {
      method: "POST",
      headers: { authorization: "Bearer " + sessions.second },
      body: photo,
    });
    assert.equal(uploaded.status, 201);
    const { message } = await uploaded.json();
    assert.equal(message.hasPhoto, true);
    const received = (await request("first", path)).messages.find((item) => item.id === message.id);
    assert.equal(received.body, "Kitchen");
    assert.equal(received.hasPhoto, true);
    assert.equal(received.photo, undefined);
    const image = await request("first", path + "/photos/" + encodeURIComponent(message.id));
    assert.match(image.data, /^data:image\/jpeg;base64,/);
    const { household } = await request("first", "/households", "POST", { name: "Test household" });
    const home = "/households/" + household.id;
    await db.friendship.create({
      data: {
        requesterId: ids[0],
        recipientId: ids[1],
        status: "ACCEPTED",
        acceptedAt: new Date(),
      },
    });
    await request("first", home + "/invitations", "POST", { userId: ids[1] });
    assert.equal(
      (await request("second", "/households/invitations")).invitations[0].householdId,
      household.id,
    );
    await request("second", home + "/accept", "POST", {});
    const terms = home + "/agreement";
    const first = await request("first", terms, "PUT", { monthlyRent: 20000 });
    await request("second", terms + "/acknowledge", "POST", first.agreement);
    assert.equal((await request("first", terms)).agreement.acknowledgements.length, 1);
    const revised = await request("first", terms, "PUT", { monthlyRent: 21000 });
    assert.equal(revised.agreement.acknowledgements.length, 0);
    const stale = await fetch(base + terms + "/acknowledge", {
      method: "POST",
      headers: { authorization: "Bearer " + sessions.second, "Content-Type": "application/json" },
      body: JSON.stringify(first.agreement),
    });
    assert.equal(stale.status, 409);
    await request("second", terms + "/acknowledge", "POST", revised.agreement);
    if (process.env.FLATMATE_LOCAL_BENCHMARK === "1") {
      for (const concurrency of [1, 8, 24, 48]) {
        const times = [];
        const paths = ["/messages", "/profiles/me", "/flatmates/dashboard", path];
        const started = performance.now();
        const workers = await Promise.allSettled(
          Array.from({ length: concurrency }, async (_, worker) => {
            for (let iteration = 0; iteration < 12; iteration++) {
              const start = performance.now();
              await request(
                worker % 2 ? "first" : "second",
                paths[(worker + iteration) % paths.length],
              );
              times.push(performance.now() - start);
            }
          }),
        );
        const duration = performance.now() - started;
        times.sort((a, b) => a - b);
        console.log("Local read workload", {
          concurrency,
          requests: times.length,
          p50ms: Math.ceil(times[Math.ceil(times.length / 2) - 1]),
          maxMs: Math.ceil(times.at(-1)),
          failedWorkers: workers.filter((w) => w.status === "rejected").length,
          p95ms: Math.ceil(times[Math.ceil(times.length * 0.95) - 1]),
          requestsPerSecond: Math.round((times.length * 1000) / duration),
        });
        for (const worker of workers) if (worker.status === "rejected") throw worker.reason;
        assert.equal(times.length, concurrency * 12);
      }
    }
    assert.equal(await db.match.count({ where: { id: match.matchId } }), 1);
  } finally {
    if (app) await app.close();
    try {
      await db.user.deleteMany({ where: { email: { in: users.map((u) => u.email) } } });
    } finally {
      await db.$disconnect();
    }
  }
});

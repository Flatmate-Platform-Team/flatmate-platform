require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Module, UnauthorizedException } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const { FriendsController } = require("../dist/moments/friends.controller");
const { HouseholdsController } = require("../dist/moments/households.controller");
const { MomentsService } = require("../dist/moments/moments.service");
const { AuthService } = require("../dist/auth/auth.service");
const { PrismaService } = require("../dist/prisma/prisma.service");

// Two mutual matches and a third account that cannot act on their invitations.
async function setup(t) {
  const notices = [];
  let edge,
    member,
    blocked = false;
  const home = { id: "flat", creatorId: "a", name: "Blue house" };
  const matches = (row, where) =>
    !!row &&
    Object.entries(where).every(([key, v]) =>
      key === "OR" ? v.some((filter) => matches(row, filter)) : row[key] === v,
    );
  const db = {
    $transaction: async (fn) => fn(db),
    $queryRaw: async (_, a, b) =>
      [a, b].filter((id) => ["a", "b", "c"].includes(id)).map((id) => ({ id, status: "ACTIVE" })),
    block: { findFirst: async () => (blocked ? {} : null) },
    user: {
      findMany: async ({ where, select }) => {
        const me = where.id.not;
        assert.deepEqual(where.blocksSent.none, { blockedUserId: me });
        assert.deepEqual(where.blocksReceived.none, { blockerId: me });
        assert.equal(where.status, "ACTIVE");
        assert.equal(select.householdMemberships.where.household.creatorId, me);
        if (blocked || me === "c") return [];
        const id = me === "a" ? "b" : "a";
        return [
          {
            id,
            displayName: id,
            profile: null,
            matchesAsFirst: id === "a" ? [{ id: "match" }] : [],
            matchesAsSecond: id === "b" ? [{ id: "match" }] : [],
            friendshipsSent: edge?.requesterId === id ? [edge] : [],
            friendshipsReceived: edge?.recipientId === id ? [edge] : [],
            householdMemberships: member?.userId === id ? [member] : [],
          },
        ];
      },
    },
    friendship: {
      findFirst: async ({ where }) => (matches(edge, where) ? edge : null),
      create: async ({ data }) => {
        assert.equal(edge, undefined);
        edge = { ...data, status: "PENDING", id: "request" };
        return edge;
      },
      update: async ({ data }) => Object.assign(edge, data),
      updateMany: async ({ where, data }) => {
        if (!matches(edge, where)) return { count: 0 };
        Object.assign(edge, data);
        return { count: 1 };
      },
      deleteMany: async ({ where }) => {
        if (!matches(edge, where)) return { count: 0 };
        edge = undefined;
        return { count: 1 };
      },
    },
    household: {
      findFirst: async ({ where }) => (matches(home, where) ? home : null),
      findMany: async ({ where }) => (matches(home, where) ? [home] : []),
    },
    householdMember: {
      findUnique: async ({ where }) => (matches(member, where.householdId_userId) ? member : null),
      findFirst: async ({ where }) =>
        matches(member, where) ? { ...member, household: home } : null,
      create: async ({ data }) => {
        assert.equal(member, undefined);
        member = { ...data, id: "invite" };
        return member;
      },
      updateMany: async ({ where, data }) => {
        if (!matches(member, where)) return { count: 0 };
        Object.assign(member, data);
        return { count: 1 };
      },
      deleteMany: async ({ where }) => {
        if (!matches(member, where)) return { count: 0 };
        member = undefined;
        return { count: 1 };
      },
    },
  };
  class TestModule {}
  Module({
    controllers: [FriendsController, HouseholdsController],
    providers: [
      { provide: PrismaService, useValue: db },
      {
        provide: AuthService,
        useValue: {
          getUserFromRequest: async (cookie, bearer) => {
            const id = bearer?.slice(7) ?? cookie?.slice(3);
            if (!id) throw new UnauthorizedException();
            return { id };
          },
        },
      },
      { provide: MomentsService, useValue: { notify: async (...args) => notices.push(args[3]) } },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const api = await app.getUrl();
  async function call(as, path, method = "POST", status = method === "POST" ? 201 : 200) {
    const headers = { "Content-Type": "application/json" };
    if (as === "a") headers.cookie = "id=a";
    else if (as) headers.Authorization = "Bearer " + as;
    const response = await fetch(api + path, {
      method,
      headers,
      body: path.endsWith("/invitations") ? JSON.stringify({ userId: "b" }) : undefined,
    });
    const result = await response.json();
    assert.equal(response.status, status, as + " " + path + " " + JSON.stringify(result));
    return result;
  }
  return {
    call,
    notices,
    block: () => {
      blocked = true;
    },
    person: async (as) => (await call(as, "/friends/circle", "GET")).people[0],
  };
}
const invite = "/households/flat/invitations",
  accept = "/households/flat/accept";
test("matches can become friends, then a host invites and only the recipient can join", async (t) => {
  const { call, notices, person } = await setup(t);
  await call(null, "/friends/circle", "GET", 401);
  assert.equal((await person("a")).state, "NONE");
  await call("a", "/friends/a/request", "POST", 400);
  await call("a", "/friends/b/request");
  await call("a", "/friends/b/request");
  assert.equal((await person("a")).state, "SENT");
  assert.equal((await person("b")).state, "INCOMING");
  await call("a", invite, "POST", 404);
  await call("c", "/friends/a/accept", "POST", 404);
  await call("b", "/friends/a/accept");
  assert.equal((await person("a")).state, "FRIENDS");
  await call("a", "/friends/b/request", "DELETE", 404);
  await call("c", invite, "POST", 404);
  await call("a", invite);
  await call("a", invite);
  assert.equal((await person("a")).memberships[0].status, "INVITED");
  await call("c", accept, "POST", 404);
  await call("b", accept);
  await call("b", invite + "/me", "DELETE", 404);
  await call("a", invite);
  assert.equal((await person("a")).memberships[0].status, "ACTIVE");
  assert.deepEqual(notices, ["FRIEND_REQUEST", "FRIEND_ACCEPTED", "HOUSEHOLD_INVITE"]);
});
test("cancel, decline, crossed requests, withdrawn friendships and blocks", async (t) => {
  const { call, person, block } = await setup(t);
  for (const actor of ["a", "b"]) {
    await call("b", "/friends/a/request");
    await call(actor, actor === "a" ? "/friends/b/request" : "/friends/a/request", "DELETE");
    assert.equal((await person("a")).state, "NONE");
  }
  await call("b", "/friends/a/request");
  await call("a", "/friends/b/request");
  await call("a", invite);
  await call("b", invite + "/me", "DELETE");
  await call("b", accept, "POST", 404);
  await call("a", invite);
  await call("a", "/friends/b", "DELETE");
  await call("b", accept, "POST", 404);
  await call("a", "/friends/b/request");
  await call("b", "/friends/a/accept");
  await call("a", invite);
  block();
  await call("b", accept, "POST", 404);
  await call("a", invite, "POST", 404);
  await call("b", "/friends/a/request", "POST", 404);
  assert.equal(await person("a"), undefined);
});

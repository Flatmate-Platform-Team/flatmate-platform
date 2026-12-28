require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const {
  DiscoveryController,
  MatchesController,
} = require("../dist/discovery/discovery.controller.js");
const { MessagesController } = require("../dist/messages/messages.controller.js");
const { AuthService } = require("../dist/auth/auth.service.js");
const { AuthRateLimitService } = require("../dist/auth/auth-rate-limit.service.js");
const { PrismaService } = require("../dist/prisma/prisma.service.js");

// This repository models the workflow in memory. It does not execute PostgreSQL SQL.
function journeyRepository() {
  const users = { a: { id: "a", displayName: "Asha" }, b: { id: "b", displayName: "Dev" } };
  const likes = new Set();
  const matches = new Map();
  const messages = new Map();
  const pairKey = (pair) => pair.firstUserId + ":" + pair.secondUserId;
  const db = {
    user: { findFirst: async ({ where }) => users[where.id] ?? null },
    block: { findFirst: async () => null, findMany: async () => [] },
    profile: { findUnique: async () => null },
    like: {
      upsert: async ({ create }) => {
        likes.add(create.fromUserId + ":" + create.toUserId);
      },
      findUnique: async ({ where }) =>
        likes.has(where.fromUserId_toUserId.fromUserId + ":" + where.fromUserId_toUserId.toUserId)
          ? { id: "like" }
          : null,
    },
    match: {
      upsert: async ({ create }) => {
        const key = pairKey(create);
        if (!matches.has(key))
          matches.set(key, { ...create, id: "match-1", createdAt: new Date() });
        return matches.get(key);
      },
      findMany: async () => [],
    },
    $executeRaw: async (strings, ...values) => {
      if (strings.join("?").includes('INSERT INTO "Message"')) {
        const [id, matchId, senderId, body, photo] = values;
        if (!messages.has(id))
          messages.set(id, {
            photo,
            hasPhoto: Boolean(photo),
            id,
            matchId,
            senderId,
            body,
            createdAt: new Date(),
            readAt: null,
          });
      } else if (strings.join("?").includes('UPDATE "Message"')) {
        const [matchId, userId] = values;
        for (const message of messages.values())
          if (message.matchId === matchId && message.senderId !== userId)
            message.readAt = new Date();
      } else throw Error("Unexpected write query");
    },
    $queryRaw: async (strings, ...values) => {
      const sql = strings.join("?");
      if (sql.includes('SELECT "photo"')) {
        const item = messages.get(values[1]);
        return item?.matchId === values[0] && item.photo ? [{ photo: item.photo }] : [];
      }
      if (sql.includes('SELECT peer."id"')) {
        const userId = values[0];
        const match = [...matches.values()].find((item) => item.id === values[1]);
        if (!match) return [];
        return [
          {
            ...users[match.firstUserId === userId ? match.secondUserId : match.firstUserId],
            city: null,
            avatarUrl: null,
          },
        ];
      }
      if (sql.includes('SELECT msg."id"')) {
        return [...messages.values()]
          .filter((item) => item.matchId === values[0])
          .reverse()
          .map(({ photo, ...item }) => ({ ...item, senderName: users[item.senderId].displayName }));
      }
      if (sql.includes('FROM "Message" WHERE')) {
        const item = messages.get(values[1]);
        if (!item) return [];
        const { photo, ...result } = item;
        return [{ ...result, senderName: values[0] }];
      }
      if (sql.includes('SELECT m."id"')) {
        const userId = values[0];
        return [...matches.values()].map((match) => {
          const peer = users[match.firstUserId === userId ? match.secondUserId : match.firstUserId];
          const history = [...messages.values()].filter((item) => item.matchId === match.id);
          const last = history.at(-1);
          return {
            matchId: match.id,
            personId: peer.id,
            displayName: peer.displayName,
            city: null,
            avatarUrl: null,
            matchedAt: match.createdAt,
            lastMessage: last?.body ?? null,
            lastMessageAt: last?.createdAt ?? null,
            unreadCount: history.filter((item) => item.senderId !== userId && !item.readAt).length,
          };
        });
      }
      throw Error("Unexpected read query");
    },
  };
  return { db, matches };
}

test("two members match, exchange messages and see unread counts over HTTP", async (t) => {
  const { db, matches } = journeyRepository();
  let actor = { id: "a", displayName: "Asha" };
  class JourneyModule {}
  Module({
    controllers: [DiscoveryController, MatchesController, MessagesController],
    providers: [
      { provide: AuthService, useValue: { getUserFromRequest: async () => actor } },
      { provide: PrismaService, useValue: db },
      { provide: AuthRateLimitService, useValue: { consume() {} } },
    ],
  })(JourneyModule);
  const app = await NestFactory.create(JourneyModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + app.getHttpServer().address().port;
  async function request(path, body) {
    const response = await fetch(base + path, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.ok(response.ok, `${path} returned ${response.status}`);
    return response.json();
  }
  assert.equal((await request("/flatmates/b/like", {})).matched, false);
  actor = { id: "b", displayName: "Dev" };
  const match = await request("/flatmates/a/like", {});
  assert.equal(match.matched, true);
  assert.equal((await request("/flatmates/a/like", {})).matchId, match.matchId);
  assert.equal(matches.size, 1);
  const sent = await request("/messages/" + match.matchId, { body: "Hello Asha" });
  assert.equal(sent.message.isMine, true);
  actor = { id: "a", displayName: "Asha" };
  assert.equal((await request("/messages")).conversations[0].unreadCount, 1);
  const history = await request("/messages/" + match.matchId);
  assert.equal(history.messages[0].body, "Hello Asha");
  assert.equal(history.messages[0].isMine, false);
  assert.equal((await request("/messages")).conversations[0].unreadCount, 0);
  await request("/messages/" + match.matchId, { body: "Hi Dev" });
  actor = { id: "b", displayName: "Dev" };
  const reply = await request("/messages/" + match.matchId);
  assert.deepEqual(
    reply.messages.map((item) => item.body),
    ["Hello Asha", "Hi Dev"],
  );
  assert.equal(reply.messages[1].isMine, false);
  const png = await require("sharp")({
    create: { width: 10, height: 10, channels: 3, background: "blue" },
  })
    .png()
    .toBuffer();
  const path = "/messages/" + match.matchId;
  const clientId = require("node:crypto").randomUUID();
  async function upload(bytes) {
    const form = new FormData();
    form.append("clientId", clientId);
    form.append("photo", new Blob([bytes]), "room.png");
    return fetch(base + path, { method: "POST", body: form });
  }
  assert.equal((await upload("invalid")).status, 400);
  const sentPhoto = await (await upload(png)).json();
  assert.equal(sentPhoto.message.hasPhoto, true);
  assert.equal(sentPhoto.message.body, "Photo");
  await upload(png);
  actor = { id: "a", displayName: "Asha" };
  const page = await request(path);
  assert.equal(page.messages.length, 3);
  assert.equal(page.messages.at(-1).hasPhoto, true);
  assert.equal(page.messages.at(-1).photo, undefined);
  const image = await request(path + "/photos/" + encodeURIComponent(sentPhoto.message.id));
  assert.match(image.data, /^data:image\/jpeg;base64,/);
  assert.equal((await fetch(base + path + "/photos/missing")).status, 404);
});

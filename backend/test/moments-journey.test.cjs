require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const sharp = require("sharp");
const {
  MomentsController,
  NotificationsController,
} = require("../dist/moments/moments.controller.js");
const { MomentsService } = require("../dist/moments/moments.service.js");
const { MomentsStorageService } = require("../dist/moments/moments-storage.service.js");
const { MomentsGateway } = require("../dist/moments/moments.gateway.js");
const { AuthService } = require("../dist/auth/auth.service.js");
const { PrismaService } = require("../dist/prisma/prisma.service.js");

// Models the application workflow without opening PostgreSQL or object storage.
function isolateSettings(t) {
  const original = process.env;
  process.env = { ...original };
  t.after(() => {
    process.env = original;
  });
}
function fixture() {
  const users = {
    a: { id: "a", displayName: "Asha", profile: { momentsPublic: true } },
    b: { id: "b", displayName: "Dev", profile: { momentsPublic: true } },
  };
  const moments = new Map();
  const views = new Map();
  const reactions = new Map();
  const memories = new Map();
  const replies = [];
  const notifications = [];
  const key = (id, user) => id + ":" + user;
  const card = (row, viewer) =>
    row && {
      ...row,
      owner: users[row.ownerId],
      views: views.has(key(row.id, viewer)) ? [{ id: "view" }] : [],
      reactions: reactions.has(key(row.id, viewer)) ? [reactions.get(key(row.id, viewer))] : [],
    };
  const db = {
    friendship: { findMany: async () => [{ requesterId: "a", recipientId: "b" }] },
    match: { findMany: async () => [] },
    householdMember: { findMany: async () => [] },
    block: { findMany: async () => [], findFirst: async () => null },
    profile: { findUnique: async () => ({ momentsPublic: true }) },
    moment: {
      create: async ({ data }) => {
        const row = { ...data, id: "moment-1", createdAt: new Date() };
        moments.set(row.id, row);
        return card(row, row.ownerId);
      },
      findUnique: async ({ where, select }) => {
        const row = moments.get(where.id);
        if (row && select?.memories)
          return { ...row, memories: [...memories.values()].filter((m) => m.momentId === row.id) };
        return card(row, "");
      },
      findMany: async ({ where }) =>
        [...moments.values()]
          .filter((row) =>
            where.expiresAt?.lte
              ? row.expiresAt <= where.expiresAt.lte &&
                ![...memories.values()].some((m) => m.momentId === row.id)
              : (!where.ownerId || row.ownerId === where.ownerId) && row.expiresAt > new Date(),
          )
          .map((row) => card(row, "")),
      deleteMany: async ({ where }) => ({ count: moments.delete(where.id) ? 1 : 0 }),
    },
    momentView: {
      upsert: async ({ create }) => {
        views.set(key(create.momentId, create.viewerId), create);
      },
      count: async () => views.size,
    },
    momentReaction: {
      findUnique: async ({ where }) => {
        const p = where.momentId_userId;
        return reactions.get(key(p.momentId, p.userId)) ?? null;
      },
      upsert: async ({ where, create, update }) => {
        const p = where.momentId_userId;
        const k = key(p.momentId, p.userId);
        const row = reactions.has(k) ? { ...reactions.get(k), ...update } : create;
        reactions.set(k, row);
        return row;
      },
      groupBy: async () =>
        [...reactions.values()].map((r) => ({ emoji: r.emoji, _count: { _all: 1 } })),
    },
    momentReply: {
      create: async ({ data }) => {
        const row = { ...data, id: "reply-1", sender: users[data.senderId] };
        replies.push(row);
        return row;
      },
      findMany: async ({ where }) =>
        replies.filter(
          (r) =>
            r.momentId === where.momentId && (!where.senderId || r.senderId === where.senderId),
        ),
      count: async ({ where }) => replies.filter((r) => r.momentId === where.momentId).length,
    },
    momentMemory: {
      upsert: async ({ create }) => {
        memories.set(key(create.momentId, create.userId), create);
      },
      findUnique: async ({ where }) => {
        const p = where.momentId_userId;
        return memories.get(key(p.momentId, p.userId)) ?? null;
      },
      findMany: async ({ where }) =>
        [...memories.values()]
          .filter((m) => m.userId === where.userId)
          .map((m) => ({ moment: card(moments.get(m.momentId), m.userId), savedAt: new Date() })),
      deleteMany: async ({ where }) => {
        memories.delete(key(where.momentId, where.userId));
      },
    },
    notification: {
      create: async ({ data }) => {
        const row = { ...data, id: "notice-" + notifications.length };
        notifications.push(row);
        return row;
      },
      findMany: async ({ where }) =>
        notifications.filter((n) => n.recipientId === where.recipientId),
    },
  };
  return { db, moments };
}

test("Moment publishing, viewing, reactions, replies and memories over HTTP", async (t) => {
  const { db, moments } = fixture();
  isolateSettings(t);
  const fs = require("node:fs");
  const { LocalMediaController, useLocalMoments } = require("../dist/moments/local-media");
  const dir = fs.mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "flattik-moment-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  process.env.MOMENTS_LOCAL_DIR = dir;
  delete process.env.MOMENTS_S3_REGION;
  delete process.env.MOMENTS_STORAGE;
  process.env.NODE_ENV = "production";
  assert.equal(useLocalMoments(), false);
  process.env.NODE_ENV = "development";
  assert.equal(useLocalMoments(), true);
  const storage = new MomentsStorageService();
  let actor = "a";
  class TestModule {}
  Module({
    controllers: [LocalMediaController, MomentsController, NotificationsController],
    providers: [
      MomentsService,
      { provide: AuthService, useValue: { getUserFromRequest: async () => ({ id: actor }) } },
      { provide: PrismaService, useValue: db },
      { provide: MomentsStorageService, useValue: storage },
      { provide: MomentsGateway, useValue: { notifyUser() {} } },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + app.getHttpServer().address().port;
  async function request(path, method = "GET", body) {
    const form = body instanceof FormData;
    const response = await fetch(base + path, {
      method,
      headers: body && !form ? { "Content-Type": "application/json" } : {},
      body: body ? (form ? body : JSON.stringify(body)) : undefined,
    });
    const result = await response.json();
    assert.ok(
      response.ok,
      `${method} ${path} returned ${response.status}: ${result.message ?? ""}`,
    );
    return result;
  }
  const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#526dff" } })
    .png()
    .toBuffer();
  const form = new FormData();
  form.append("media", new Blob([png], { type: "image/png" }), "moment.png");
  form.append("caption", "A quiet morning");
  form.append("overlayText", "");
  form.append("sticker", "");
  form.append("locationLabel", "");
  form.append("audience", "FRIENDS");
  form.append("allowSaving", "true");
  form.append("filter", "natural");
  const created = (await request("/moments", "POST", form)).moment;
  assert.equal(created.caption, "A quiet morning");
  const lifetime = Date.parse(created.expiresAt) - Date.parse(created.createdAt);
  assert.ok(Math.abs(lifetime - 24 * 60 * 60 * 1000) < 1000);
  for (let replay = 0; replay < 2; replay++) {
    const mine = await request("/moments/mine");
    assert.equal(mine.moments[0].relationship, "MINE");
    assert.equal(mine.moments[0].expiresAt, created.expiresAt);
    const detail = await request("/moments/" + created.id);
    assert.equal(detail.moment.id, created.id);
    await request("/moments/" + created.id + "/views", "POST");
  }
  assert.equal((await request("/moments/" + created.id + "/analytics")).views, 0);
  const url = base + created.mediaUrl;
  const photo = await fetch(url);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get("cache-control"), "private, no-store");
  assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format, "webp");
  assert.equal(
    (await fetch(url.replace(/\/moment-media\/(\d+)\/./, "/moment-media/$1/!"))).status,
    404,
  );
  const clock = t.mock.method(Date, "now", () => Number(created.mediaUrl.split("/")[2]) + 1);
  assert.equal((await fetch(url)).status, 404);
  clock.mock.restore();
  await assert.rejects(storage.readUrl("local:v1/../test.webp"));

  assert.equal(fs.readdirSync(dir).length, 1);
  actor = "b";
  assert.equal((await request("/moments/feed")).moments[0].id, created.id);
  await request(`/moments/${created.id}/views`, "POST");
  await request(`/moments/${created.id}/reactions`, "POST", { emoji: "✨" });
  await request(`/moments/${created.id}/replies`, "POST", { body: "Looks lovely" });
  await request(`/moments/${created.id}/save`, "POST");
  assert.equal((await request("/moments/memories")).moments[0].id, created.id);
  actor = "a";
  assert.equal((await request(`/moments/${created.id}/analytics`)).views, 1);
  assert.equal((await request(`/moments/${created.id}/replies`)).replies[0].body, "Looks lovely");
  assert.equal((await request("/notifications")).unreadCount, 2);
  moments.get(created.id).expiresAt = new Date(Date.now() - 1000);
  assert.equal((await request("/moments/mine")).moments.length, 0);
  assert.equal((await fetch(base + "/moments/" + created.id)).status, 404);
  assert.equal(await app.get(MomentsService).expireBatch(), 0);
  assert.equal(fs.readdirSync(dir).length, 1);
  actor = "b";
  assert.equal((await request(`/moments/${created.id}/memory`)).moment.id, created.id);
  await request(`/moments/${created.id}/save`, "DELETE");
  assert.equal(fs.readdirSync(dir).length, 0);
  assert.equal((await fetch(url)).status, 404);
});

test("video processing produces an MP4 from a short clip", async (t) => {
  const { existsSync } = require("node:fs");
  const { mkdtemp, readFile, rm } = require("node:fs/promises");
  const { tmpdir } = require("node:os");
  const { join } = require("node:path");
  const { execFileSync } = require("node:child_process");
  const ffmpeg = require("ffmpeg-static");
  if (!ffmpeg || !existsSync(ffmpeg)) {
    t.skip("Video processor is unavailable on this platform.");
    return;
  }
  const directory = await mkdtemp(join(tmpdir(), "flatmate-video-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const input = join(directory, "clip.mp4");
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=64x64:r=10",
      "-t",
      "1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      input,
    ],
    { windowsHide: true },
  );
  const result = await new MomentsStorageService().sanitize(
    await readFile(input),
    "video/mp4",
    "natural",
  );
  assert.equal(result.contentType, "video/mp4");
  isolateSettings(t);
  process.env.MOMENTS_LOCAL_DIR = directory;
  process.env.NODE_ENV = "test";
  process.env.MOMENTS_STORAGE = "local";
  const { LocalMediaController } = require("../dist/moments/local-media");
  class VideoModule {}
  Module({ controllers: [LocalMediaController] })(VideoModule);
  const app = await NestFactory.create(VideoModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const store = new MomentsStorageService(),
    key = "local:v1/" + require("node:crypto").randomUUID() + ".mp4";
  await store.put(key, result.buffer, result.contentType);
  const partial = await fetch((await app.getUrl()) + (await store.readUrl(key)), {
    headers: { Range: "bytes=4-7" },
  });
  assert.equal(partial.status, 206);
  assert.equal(await partial.text(), "ftyp");
  await store.remove(key);
  assert.equal(result.buffer.toString("ascii", 4, 8), "ftyp");
});

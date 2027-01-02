require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Module, UnauthorizedException } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const sharp = require("sharp");
const { ProfilePhotoController, PhotoGuard } = require("../dist/profiles/profile-photo.controller");
const { ListingMediaController } = require("../dist/listings/listing-media.controller");
const { ListingStorage } = require("../dist/listings/listing-storage");
const { AuthService } = require("../dist/auth/auth.service");
const { AuthRateLimitService } = require("../dist/auth/auth-rate-limit.service");
const { PrismaService } = require("../dist/prisma/prisma.service");

test("profile pictures authenticate edits, normalize uploads and retire superseded links", async (t) => {
  let profile = null;
  const pending = [],
    store = new Map();
  const db = {
    $transaction: (cb) => cb(db),
    $queryRaw: async () => [],
    $executeRaw: async (_, old) => pending.push(old),
    profile: {
      findUnique: async () => profile,
      upsert: async ({ where, create, update }) => {
        assert.equal(where.userId, "me");
        profile = profile ? { ...profile, ...update } : create;
      },
      findFirst: async ({ where }) => (where.avatarUrl === profile?.avatarUrl ? { id: "p" } : null),
    },
  };
  const files = {
    put: async (id, data) => store.set(id, data),
    read: async (id) => store.get(id),
    remove: async (id) => store.delete(id),
  };
  const auth = {
    getUserFromRequest: async (cookie, header) => {
      if (header !== "Bearer demo" && cookie !== "test=session") throw new UnauthorizedException();
      return { id: "me" };
    },
  };
  class TestModule {}
  Module({
    controllers: [ProfilePhotoController, ListingMediaController],
    providers: [
      PhotoGuard,
      { provide: AuthService, useValue: auth },
      { provide: AuthRateLimitService, useValue: { consume: async () => {} } },
      { provide: PrismaService, useValue: db },
      { provide: ListingStorage, useValue: files },
    ],
  })(TestModule);
  const app = await NestFactory.create(TestModule, { logger: false, abortOnError: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl(),
    url = base + "/profiles/me/photo",
    bearer = { Authorization: "Bearer demo" };
  function put(bytes, headers) {
    const body = new FormData();
    body.append("photo", new Blob([bytes], { type: "image/png" }), "portrait.png");
    return fetch(url, { method: "PUT", headers, body });
  }
  const photo = await sharp({
    create: { width: 760, height: 820, channels: 3, background: "#304ffe" },
  })
    .withMetadata()
    .png()
    .toBuffer();
  assert.equal((await put(photo, {})).status, 401);
  assert.equal((await put("bad image", bearer)).status, 400);
  assert.equal((await put(Buffer.alloc(6291457), bearer)).status, 413);
  assert.equal(store.size, 0);
  const first = await put(photo, bearer);
  assert.equal(first.status, 200);
  const { avatarUrl } = await first.json();
  const res = await fetch(base + avatarUrl);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("cache-control"), /no-store/);
  const meta = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
  assert.deepEqual(
    [meta.width, meta.height, meta.format, meta.exif],
    [512, 512, "jpeg", undefined],
  );
  assert.equal(
    (await fetch(base + avatarUrl.replace("profile-photos", "listing-media"))).status,
    404,
  );
  const second = await put(photo, { cookie: "test=session" });
  assert.equal(second.status, 200);
  const updated = (await second.json()).avatarUrl;
  assert.notEqual(updated, avatarUrl);
  assert.equal((await fetch(base + avatarUrl)).status, 404);
  assert.equal((await fetch(url, { method: "DELETE" })).status, 401);
  assert.equal((await fetch(url, { method: "DELETE", headers: bearer })).status, 200);
  assert.equal((await fetch(base + updated)).status, 404);
  assert.deepEqual(pending, [avatarUrl, updated]);
});

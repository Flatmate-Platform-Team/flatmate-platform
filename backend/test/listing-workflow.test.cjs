require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtemp, rm } = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const sharp = require("sharp");
const { ListingsController } = require("../dist/listings/listings.controller.js");
const { ListingMediaController } = require("../dist/listings/listing-media.controller.js");
const { AdminController } = require("../dist/admin/admin.controller.js");
const { AuthService } = require("../dist/auth/auth.service.js");
const { PrismaService } = require("../dist/prisma/prisma.service.js");
const { MomentsStorageService } = require("../dist/moments/moments-storage.service.js");

// A small test repository for the listing workflow. No database is opened.
function listingRepository() {
  const rows = new Map();
  const saves = new Map();
  let clock = Date.now();
  const now = () => new Date(++clock);
  function matches(row, where = {}) {
    return Object.entries(where).every(([key, value]) => {
      if (key === "owner") return matches(row.owner, value);
      if (value && typeof value === "object" && "not" in value) return row[key] !== value.not;
      if (value instanceof Date) return row[key]?.getTime() === value.getTime();
      if (value && typeof value === "object" && "in" in value) return value.in.includes(row[key]);
      return row[key] === value;
    });
  }
  function project(row, select) {
    if (!row) return null;
    const record = { ...row, owner: { displayName: "Test owner" } };
    if (!select) return record;
    return Object.fromEntries(
      Object.keys(select)
        .filter((key) => select[key])
        .map((key) => [key, record[key]]),
    );
  }
  const listing = {
    async create({ data, select }) {
      const row = {
        id: "listing-" + (rows.size + 1),
        status: "ACTIVE",
        owner: { status: "ACTIVE" },
        reviewStatus: "PENDING",
        reviewNote: null,
        reviewedAt: null,
        createdAt: now(),
        updatedAt: now(),
        ...data,
      };
      rows.set(row.id, row);
      return project(row, select);
    },
    async findMany({ where, select }) {
      return [...rows.values()]
        .filter((row) => matches(row, where))
        .map((row) => project(row, select));
    },
    async findFirst({ where, select }) {
      return project(
        [...rows.values()].find((row) => matches(row, where)),
        select,
      );
    },
    async findUnique({ where, select }) {
      return project(rows.get(where.id), select);
    },
    async update({ where, data, select }) {
      const row = rows.get(where.id);
      Object.assign(row, data, { updatedAt: now() });
      return project(row, select);
    },
    async updateMany({ where, data }) {
      const matching = [...rows.values()].filter((row) => matches(row, where));
      for (const row of matching) Object.assign(row, data, { updatedAt: now() });
      return { count: matching.length };
    },
  };
  const savedListing = {
    async upsert({ create }) {
      saves.set(create.userId + ":" + create.listingId, create);
    },
    async deleteMany({ where }) {
      saves.delete(where.userId + ":" + where.listingId);
    },
    async findMany({ where }) {
      return [...saves.values()]
        .filter((save) => save.userId === where.userId)
        .map((save) => rows.get(save.listingId))
        .filter((row) => row && matches(row, where.listing))
        .map((row) => ({ listing: project(row) }));
    },
  };
  return { listing, savedListing };
}

test("photo upload, review, publication, editing and saving work over HTTP", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "avenli-listing-test-"));
  process.env.LISTING_STORAGE = "local";
  process.env.LISTING_MEDIA_DIR = directory;
  let app;
  t.after(async () => {
    if (app) await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  let actor = { id: "owner", role: "USER" };
  const identity = {
    getUserFromRequest: async () => actor,
    getUserFromCookie: async () => actor,
  };
  class WorkflowModule {}
  Module({
    controllers: [ListingsController, ListingMediaController, AdminController],
    providers: [
      require("../dist/listings/listing-storage.js").ListingStorage,
      { provide: AuthService, useValue: identity },
      { provide: PrismaService, useValue: listingRepository() },
      { provide: MomentsStorageService, useValue: {} },
    ],
  })(WorkflowModule);
  app = await NestFactory.create(WorkflowModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + app.getHttpServer().address().port;
  async function json(path, method = "GET", body) {
    const response = await fetch(base + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  }

  const image = await sharp({
    create: { width: 320, height: 200, channels: 3, background: "#526dff" },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.append("photo", new Blob([image], { type: "image/png" }), "room.png");
  const upload = await fetch(base + "/listing-media", { method: "POST", body: form });
  assert.equal(upload.status, 201);
  const { url } = await upload.json();
  const photo = await fetch(base + url);
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get("cache-control"), "private, max-age=60");
  assert.match(photo.headers.get("content-type"), /image\/jpeg/);
  assert.equal((await sharp(Buffer.from(await photo.arrayBuffer())).metadata()).format, "jpeg");

  const second = new FormData();
  second.append("photo", new Blob([image], { type: "image/png" }), "room2.png");
  const secondUrl = (
    await (await fetch(base + "/listing-media", { method: "POST", body: second })).json()
  ).url;
  assert.notEqual(url, secondUrl);
  const draft = {
    exactPin: "18.521234,73.865921",
    title: "Bright shared room",
    description: "A quiet room with space for a desk.",
    city: "Pune",
    monthlyRent: 12000,
    bedrooms: 1,
    availableFrom: "2026-12-01",
    photoUrls: [url, secondUrl],
    amenities: ["Wi-Fi"],
  };
  const created = await json("/listings", "POST", draft);
  assert.equal(created.status, 201);
  const id = created.body.listing.id;
  assert.equal(created.body.listing.reviewStatus, "PENDING");
  assert.equal((await json("/listings")).body.listings.length, 0);
  const original = (await json("/listings/mine")).body.listings[0];
  assert.equal(original.id, id);
  assert.equal(original.latitude, 18.521234);
  assert.equal(original.longitude, 73.865921);
  assert.deepEqual(original.photoUrls, [url, secondUrl]);

  actor = { id: "admin", role: "ADMIN" };
  const queue = (await json("/admin/listing-reviews?status=PENDING")).body.listings;
  assert.equal(queue.length, 1);
  const approved = await json("/admin/listing-reviews/" + id, "PATCH", {
    status: "APPROVED",
    updatedAt: queue[0].updatedAt,
  });
  assert.equal(approved.status, 200);
  assert.equal((await json("/listings")).body.listings[0].id, id);
  const published = (await json("/listings/" + id)).body.listing;
  assert.equal(published.reviewStatus, "APPROVED");
  assert.deepEqual(published.photoUrls, [url, secondUrl]);
  assert.equal(published.latitude, 18.52);
  assert.equal(published.longitude, 73.87);
  assert.equal((await json("/listings")).body.listings[0].latitude, 18.52);

  actor = { id: "viewer", role: "USER" };
  assert.equal((await json("/listings/" + id + "/save", "POST")).status, 201);
  assert.equal((await json("/listings/saved")).body.listings[0].id, id);
  assert.equal((await json("/listings/saved")).body.listings[0].longitude, 73.87);
  actor = { id: "owner", role: "USER" };
  const edited = await json("/listings/" + id, "PATCH", { ...draft, title: "Updated shared room" });
  assert.equal(edited.body.listing.reviewStatus, "PENDING");
  assert.equal((await json("/listings")).body.listings.length, 0);
  actor = { id: "admin", role: "ADMIN" };
  const stale = await json("/admin/listing-reviews/" + id, "PATCH", {
    status: "APPROVED",
    updatedAt: queue[0].updatedAt,
  });
  assert.equal(stale.status, 409);
  const refreshed = (await json("/admin/listing-reviews?status=PENDING")).body.listings[0];
  const rejected = await json("/admin/listing-reviews/" + id, "PATCH", {
    status: "REJECTED",
    note: "Please clarify the room details.",
    updatedAt: refreshed.updatedAt,
  });
  assert.equal(rejected.status, 200);
  actor = { id: "owner", role: "USER" };
  const mine = (await json("/listings/mine")).body.listings[0];
  assert.equal(mine.reviewStatus, "REJECTED");
  assert.equal(mine.reviewNote, "Please clarify the room details.");
});

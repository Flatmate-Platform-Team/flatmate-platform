require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { randomUUID } = require("node:crypto");
const { Operations, OperationsController } = require("../dist/operations");
const { ListingStorage } = require("../dist/listings/listing-storage");
const { MomentsStorageService } = require("../dist/moments/moments-storage.service");

test("metrics count failures without recording user data and require admin access", async (t) => {
  const events = [];
  t.mock.method(console, "warn", (line) => events.push(JSON.parse(line)));
  const metrics = new Operations(),
    headers = {};
  const req = { url: "/private?secret", route: { path: "/:name" }, headers: {}, is: () => true };
  const res = Object.assign(new EventEmitter(), {
    statusCode: 503,
    writableFinished: true,
    setHeader: (key, value) => (headers[key] = value),
  });
  metrics.middleware(req, res, () => res.emit("close"));
  assert.equal(headers["Cache-Control"], "private, no-store");
  assert.equal(events[0].id, headers["X-Request-Id"]);
  assert.equal(events[0].route, "/:name");
  let role = "USER";
  const api = new OperationsController(
    metrics,
    { getUserFromCookie: () => ({ role }) },
    { consume: ({ ipLimit }) => assert.equal(ipLimit, 15) },
  );
  await assert.rejects(api.read(req), (e) => e.status === 403);
  await assert.rejects(
    api.report(req, { kind: "web-page", message: "secret" }),
    (e) => e.status === 400,
  );
  await assert.rejects(api.report(req, { kind: "secret" }), (e) => e.status === 400);
  await api.report(req, { kind: "web-page" });
  role = "ADMIN";
  const snapshot = await api.read(req);
  assert.equal(snapshot.http.serverErrors, 1);
  assert.equal(snapshot.renderFailures["web-page"], 1);
  assert.ok(!JSON.stringify(events).includes("secret"));
});

test("private object uploads, concurrent cache fills, expiry and deletion", async (t) => {
  Object.assign(process.env, {
    LISTING_STORAGE: "s3",
    MOMENTS_S3_BUCKET: "fake",
    MOMENTS_S3_REGION: "fake",
  });
  const objects = new MomentsStorageService(),
    id = randomUUID() + ".jpg",
    data = Buffer.from("jpeg");
  let reads = 0,
    stored;
  objects.client = {
    send: async (command) => {
      assert.equal(command.input.Key, "listing-photos/" + id);
      switch (command.constructor.name) {
        case "PutObjectCommand":
          stored = command.input.Body;
          return;
        case "DeleteObjectCommand":
          stored = null;
          return;
        case "GetObjectCommand":
          reads++;
          if (!stored) throw Object.assign(Error(), { name: "NoSuchKey" });
          return {
            ContentType: "image/jpeg",
            ContentLength: stored.length,
            Body: { transformToByteArray: async () => stored },
          };
        default:
          throw Error("Unexpected command");
      }
    },
  };
  const service = new ListingStorage(objects);
  await service.put(id, data);
  await Promise.all(Array.from({ length: 10 }, () => service.read(id)));
  assert.deepEqual(await service.read(id), data);
  assert.equal(reads, 1);
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 61000);
  await service.read(id);
  assert.equal(reads, 2);
  await service.remove(id);
  await assert.rejects(service.read(id), (e) => e.status === 404);
  await assert.rejects(service.read("../bad"), (e) => e.status === 404);
  assert.equal(reads, 3);
});

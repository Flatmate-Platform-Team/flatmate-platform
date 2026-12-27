require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const { HealthController } = require("../dist/health.controller.js");
const { PrismaService } = require("../dist/prisma/prisma.service.js");

test("health endpoints report application and database readiness", async (t) => {
  let ready = true;
  class HealthModule {}
  Module({
    controllers: [HealthController],
    providers: [
      {
        provide: PrismaService,
        useValue: {
          $queryRaw: async () => {
            if (!ready) throw Error("Database unavailable");
            return [{ value: 1 }];
          },
        },
      },
    ],
  })(HealthModule);
  const app = await NestFactory.create(HealthModule, { logger: false });
  t.after(() => app.close());
  await app.listen(0, "127.0.0.1");
  const base = "http://127.0.0.1:" + app.getHttpServer().address().port;
  assert.deepEqual(await (await fetch(base + "/health/live")).json(), { status: "ok" });
  const available = await fetch(base + "/health/ready");
  assert.equal(available.status, 200);
  assert.deepEqual(await available.json(), { status: "ready" });
  ready = false;
  assert.equal((await fetch(base + "/health/ready")).status, 503);
  assert.equal((await fetch(base + "/health/live")).status, 200);
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const sharp = require("sharp");
const { expo } = require("../../apps/mobile/app.json");
test("flattik ships opaque mobile and web icons plus a transparent adaptive foreground", async () => {
  assert.equal(expo.name, "flattik");
  for (const [path, size, alpha] of [
    ["apps/mobile/" + expo.icon, 1024, false],
    ["apps/mobile/" + expo.android.adaptiveIcon.foregroundImage, 1024, true],
    ["apps/web/src/app/icon.png", 64, false],
    ["apps/web/src/app/apple-icon.png", 180, false],
  ]) {
    const metadata = await sharp(resolve(__dirname, "../..", path)).metadata();
    assert.deepEqual(
      [metadata.format, metadata.width, metadata.height, metadata.hasAlpha],
      ["png", size, size, alpha],
    );
  }
});

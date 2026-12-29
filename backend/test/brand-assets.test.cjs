const { test } = require("node:test");
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const sharp = require("sharp");
const { expo } = require("../../apps/mobile/app.json");
test("flattik ships the checkmark, wordmarks and adaptive foreground", async () => {
  assert.equal(expo.name, "flattik");
  for (const [name, width, height] of [
    ["flattik", 1448, 320],
    ["flattik-stacked", 1000, 728],
  ]) {
    const meta = await sharp(
      resolve(__dirname, "../../apps/mobile/assets", name + ".png"),
    ).metadata();
    assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [width, height, true]);
  }
  for (const [path, size, alpha] of [
    ["apps/mobile/" + expo.icon, 1024, false],
    ["apps/mobile/" + expo.android.adaptiveIcon.foregroundImage, 1024, true],
    ["apps/web/src/app/icon.png", 64, true],
    ["apps/web/src/app/apple-icon.png", 180, false],
  ]) {
    const metadata = await sharp(resolve(__dirname, "../..", path)).metadata();
    assert.deepEqual(
      [metadata.format, metadata.width, metadata.height, metadata.hasAlpha],
      ["png", size, size, alpha],
    );
  }
});

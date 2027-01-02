const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const source = require("node:fs").readFileSync(
  require("node:path").resolve(__dirname, "../../../packages/shared/src/map-pin.ts"),
  "utf8",
);
const api = {};
require("node:vm").runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: api },
);
test("map centers, zoom limits and precise pin round trips", () => {
  const p = api.startMap("18.521234,73.865921", "Delhi");
  assert.equal(api.pinText(p), "18.521234,73.865921");
  const next = api.moveMap(p, 90, -72);
  assert.ok(next.lat > p.lat && next.lon > p.lon);
  assert.equal(api.pinText(api.moveMap(next, -90, 72)), api.pinText(p));
  assert.equal(api.zoomMap(p, 10).zoom, 19);
  assert.equal(api.zoomMap(p, -40).zoom, 2);
  assert.ok(api.startMap("", "Pune").zoom >= 10);
  const tiles = api.visibleTiles(p, 365, 300);
  assert.ok(tiles.length >= 4 && tiles.length <= 9);
  for (const tile of tiles)
    assert.ok(tile.left < 365 && tile.top < 300 && tile.top > -256 && tile.left > -256);
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");
const api = {};
const source = readFileSync(resolve(__dirname, "../../../packages/shared/src/circle.ts"), "utf8");
runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText,
  { exports: api },
);

test("web and mobile use the correct actions for both sides of each friendship", () => {
  const p = { id: "b", state: "NONE", matched: true, memberships: [] };
  const homes = [{ id: "flat", name: "Blue house" }];
  const options = () => api.circleOptions(p, homes);
  assert.equal(options().actions[0].label, "Add friend");
  p.state = "SENT";
  assert.equal(options().actions[0].method, "DELETE");
  p.state = "INCOMING";
  assert.equal(options().actions[0].path, "/friends/b/accept");
  assert.equal(options().actions[1].path, "/friends/b/request");
  p.state = "FRIENDS";
  assert.equal(api.circleOptions(p, []).actions.length, 0);
  assert.equal(options().actions[0].path, "/households/flat/invitations");
  assert.equal(JSON.parse(options().actions[0].body).userId, "b");
  p.memberships = [{ householdId: "flat", status: "INVITED" }];
  assert.equal(options().actions.length, 0);
  assert.match(options().label, /Invited to Blue house/);
  p.memberships[0].status = "ACTIVE";
  assert.equal(options().actions.length, 0);
  assert.match(options().label, /Member of Blue house/);
});
test("stale responses cannot undo a request and double taps send only once", async () => {
  let release,
    posts = 0,
    first = true;
  const store = api.createCircleStore(async (path, init) => {
    if (first) {
      first = false;
      return new Promise((resolve) => {
        release = resolve;
      });
    }
    if (init) {
      posts++;
      return {};
    }
    return { people: [{ id: "b", state: "SENT" }], homes: [] };
  });
  const old = store.refresh();
  const send = () => store.run("b", { method: "POST", path: "/friends/b/request" });
  await Promise.all([send(), send()]);
  release({ people: [], homes: [] });
  await old;
  assert.equal(posts, 1);
  assert.equal(store.snapshot().people[0].state, "SENT");
});

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { runInNewContext } = require("node:vm");
const ts = require("typescript");

// Exercise the real TypeScript modules with synthetic settings and an isolated cookie jar.
function load(file, globals) {
  const source = readFileSync(resolve(__dirname, "..", file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const exports = {};
  runInNewContext(outputText, { exports, require, URL, ...globals });
  return exports;
}

function config(env) {
  return load("next.config.ts", { process: { env, cwd: () => __dirname } });
}

test("only a public API origin is allowed in the browser configuration", () => {
  for (const url of [
    undefined,
    "http://localhost:4000",
    "https://api.example.test/",
    "http://[::1]:4000",
  ])
    config({ NEXT_PUBLIC_API_URL: url, INTERNAL_SECRET: "server-only" });
  assert.throws(
    () => config({ NEXT_PUBLIC_SERVICE_KEY: "private-marker" }),
    /Only NEXT_PUBLIC_API_URL/,
  );
  for (const url of [
    "https://user:private-marker@api.example.test",
    "https://api.example.test/?key=private-marker",
    "https://api.example.test/private-marker",
    "https://api.example.test#private-marker",
    "private-marker",
    "file:///private-marker",
  ]) {
    assert.throws(
      () => config({ NEXT_PUBLIC_API_URL: url }),
      (error) => error.message.includes("plain HTTP") && !error.message.includes("private-marker"),
    );
  }
});

function browser() {
  const jar = new Map([["session", "unrelated"]]);
  const document = {
    get cookie() {
      return Array.from(jar, (pair) => pair.join("=")).join("; ");
    },
    set cookie(header) {
      assert.match(header, /; Path=\/; SameSite=Lax; Max-Age=\d+; Secure$/);
      const [key, value] = header.split(";")[0].split("=");
      if (header.includes("Max-Age=0;")) jar.delete(key);
      else jar.set(key, value);
    },
  };
  const open = () =>
    load("src/lib/cookie-preferences.ts", { document, location: { protocol: "https:" } });
  return { jar, open };
}

test("preferences require opt-in, persist across visits and are removed on withdrawal", () => {
  const { jar, open } = browser();
  const first = open();
  assert.equal(first.consent(), null);
  first.rememberHomesView(true);
  assert.equal(jar.size, 1);
  assert.equal(first.saveConsent("preferences"), true);
  first.rememberHomesView(true);
  const next = open();
  assert.equal(next.prefersSavedHomes(), true);
  assert.equal(next.saveConsent("essential"), true);
  assert.equal(next.prefersSavedHomes(), false);
  next.rememberHomesView(true);
  assert.equal(jar.has("flattik_homes_view"), false);
  assert.equal(open().consent(), "essential");
  assert.equal(jar.get("session"), "unrelated");
});

test("invalid choices and unavailable cookie storage default to no optional storage", () => {
  const { jar, open } = browser();
  jar.set("flattik_consent_v1", "unknown");
  jar.set("flattik_homes_view", "saved");
  assert.equal(open().prefersSavedHomes(), false);
  const blocked = load("src/lib/cookie-preferences.ts", {
    document: {
      get cookie() {
        throw Error("blocked");
      },
      set cookie(value) {
        throw Error("blocked");
      },
    },
    location: { protocol: "https:" },
  });
  assert.equal(blocked.saveConsent("preferences"), false);
  assert.equal(blocked.prefersSavedHomes(), false);
});

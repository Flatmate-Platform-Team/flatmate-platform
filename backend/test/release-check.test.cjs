const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checks } = require("../../scripts/release-check.cjs");
test("release check reports missing metadata and absent public pages", () => {
  assert.ok(checks({}, () => false).every(([, pass]) => !pass));
  const fixture = {
    ios: { bundleIdentifier: "org.example.app" },
    android: { package: "org.example.app" },
    extra: { eas: { projectId: "12345678-1234-1234-1234-123456789abc" } },
    icon: "icon.png",
  };
  assert.ok(checks(fixture, () => true).every(([, pass]) => pass));
  assert.equal(checks(fixture, () => false).filter(([, pass]) => !pass).length, 3);
});

const configure = require("../../apps/mobile/app.config.js");
const { expo: config } = require("../../apps/mobile/app.json");
const profiles = require("../../apps/mobile/eas.json").build;
test("both native targets use the approved identifiers and local mode needs no cloud settings", () => {
  const app = configure({ config }, {});
  assert.equal(app.ios.bundleIdentifier, "app.flattik.mobile");
  assert.equal(app.android.package, "app.flattik.mobile");
  assert.equal(app.owner, "khalifausaid");
  assert.equal(app.extra.eas.projectId, "a92d763f-b0b5-474a-a4a1-30fa9331ddfb");
  assert.equal(app.extra.localAlertTest, false);
  assert.equal(profiles.preview.distribution, "internal");
  assert.equal(profiles.preview.android.buildType, "apk");
  assert.equal(profiles.production.android.buildType, "app-bundle");
  assert.equal(profiles.production.distribution, "store");
});
test("preview and store builds require real configuration and hide preview controls in production", () => {
  const env = {
    EAS_BUILD_PROFILE: "preview",
    EAS_BUILD_PLATFORM: "ios",
    FLATTIK_EXPO_OWNER: "demo",
    FLATTIK_EXPO_PROJECT_ID: "12345678-1234-1234-1234-123456789abc",
    EXPO_PUBLIC_API_URL: "https://api.example.test",
  };
  for (const key of ["FLATTIK_EXPO_PROJECT_ID", "FLATTIK_EXPO_OWNER", "EXPO_PUBLIC_API_URL"])
    assert.throws(() =>
      configure({ config: { ...config, owner: undefined, extra: {} } }, { ...env, [key]: "" }),
    );
  for (const url of [
    "http://example.test",
    "https://localhost",
    "https://user@example.test",
    "https://example.test/?key=value",
  ])
    assert.throws(() => configure({ config }, { ...env, EXPO_PUBLIC_API_URL: url }));
  assert.throws(() => configure({ config }, { ...env, FLATTIK_EXPO_PROJECT_ID: "invalid" }));
  assert.equal(configure({ config }, env).extra.localAlertTest, true);
  env.EAS_BUILD_PLATFORM = "android";
  assert.throws(() => configure({ config }, env), /GOOGLE_SERVICES_JSON/);
  env.GOOGLE_SERVICES_JSON = "/test/google-services.json";
  env.EAS_BUILD_PROFILE = "production";
  const app = configure({ config }, env);
  assert.equal(app.extra.localAlertTest, false);
  assert.equal(app.extra.eas.projectId, env.FLATTIK_EXPO_PROJECT_ID);
  assert.equal(app.android.googleServicesFile, env.GOOGLE_SERVICES_JSON);
});

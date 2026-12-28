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

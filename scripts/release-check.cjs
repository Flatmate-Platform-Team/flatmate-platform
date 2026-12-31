const { existsSync } = require("node:fs");
const { resolve } = require("node:path");
const { expo } = require("../apps/mobile/app.json");
const root = resolve(__dirname, "..");
function checks(app, exists = existsSync) {
  const identifier = /^[A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z][A-Za-z0-9_]*)+$/;
  return [
    [
      "iOS bundle identifier",
      identifier.test(app.ios?.bundleIdentifier ?? "") && !app.ios.bundleIdentifier.includes("_"),
    ],
    ["Android application ID", identifier.test(app.android?.package ?? "")],
    [
      "Expo project for mobile push",
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(app.extra?.eas?.projectId ?? ""),
    ],
    ["Mobile app icon", Boolean(app.icon && exists(resolve(root, "apps/mobile", app.icon)))],
    ["Privacy page", exists(resolve(root, "apps/web/src/app/privacy/page.tsx"))],
    ["Terms page", exists(resolve(root, "apps/web/src/app/terms/page.tsx"))],
  ];
}
if (require.main === module) {
  const configure = require("../apps/mobile/app.config.js");
  const app = configure({ config: expo });
  const results = checks(app);
  results.push(
    ["Expo owner", !!app.owner],
    [
      "Android notification configuration",
      !!app.android?.googleServicesFile &&
        existsSync(resolve(root, "apps/mobile", app.android.googleServicesFile)),
    ],
  );
  for (const platform of ["ios", "android"]) {
    const env = { ...process.env, EAS_BUILD_PROFILE: "production", EAS_BUILD_PLATFORM: platform };
    try {
      configure({ config: expo }, env);
      results.push([platform + " production configuration", true]);
    } catch (error) {
      results.push([platform + " production configuration (" + error.message + ")", false]);
    }
  }
  for (const [label, pass] of results) console.log(pass ? "Found" : "Missing", label);
  console.log(
    "Static project checks only. Review docs/LAUNCH.md for operational and device checks.",
  );
  if (results.some(([, pass]) => !pass)) process.exitCode = 1;
}
module.exports = { checks };

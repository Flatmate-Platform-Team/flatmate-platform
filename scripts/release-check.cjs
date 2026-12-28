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
  const results = checks(expo);
  for (const [label, pass] of results) console.log(pass ? "Found" : "Missing", label);
  console.log(
    "Static project checks only. Review docs/LAUNCH.md for operational and device checks.",
  );
  if (results.some(([, pass]) => !pass)) process.exitCode = 1;
}
module.exports = { checks };

const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");

const root = resolve(__dirname, "..");
const npm = process.env.npm_execpath;
if (!npm) {
  console.error("Run this check with npm run verify:local.");
  process.exit(1);
}

const typescript = require.resolve("typescript/bin/tsc");
const checks = [
  { name: "Backend build and automated tests", args: [npm, "test"] },
  { name: "Formatting", args: [npm, "run", "format:check"] },
  {
    name: "Web TypeScript",
    args: [typescript, "--noEmit", "--incremental", "false", "-p", "apps/web/tsconfig.json"],
  },
  { name: "Mobile TypeScript", args: [typescript, "--noEmit", "-p", "apps/mobile/tsconfig.json"] },
];

const results = [];
for (const check of checks) {
  console.log(`\n=== ${check.name} ===`);
  const start = Date.now();
  const run = spawnSync(process.execPath, check.args, {
    cwd: root,
    stdio: "inherit",
    windowsHide: true,
  });
  results.push({
    name: check.name,
    passed: run.status === 0 && !run.error,
    seconds: ((Date.now() - start) / 1000).toFixed(1),
  });
  if (run.error) console.error(`${check.name} could not start: ${run.error.message}`);
}

console.log("\nLocal verification summary");
for (const result of results)
  console.log(`${result.passed ? "PASS" : "FAIL"}  ${result.name} (${result.seconds}s)`);
if (results.some((result) => !result.passed)) process.exitCode = 1;

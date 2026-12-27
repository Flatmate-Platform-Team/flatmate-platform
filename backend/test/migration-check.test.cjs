const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { checkMigrations } = require("../scripts/check-migrations.cjs");

test("migration check reports missing and empty SQL files", (t) => {
  const root = mkdtempSync(join(tmpdir(), "avenli-migration-check-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.deepEqual(checkMigrations(root), {
    count: 0,
    issues: ["No migration folders were found."],
  });
  for (const folder of ["valid", "missing", "empty"]) mkdirSync(join(root, folder));
  writeFileSync(join(root, "valid", "migration.sql"), "SELECT 1;");
  writeFileSync(join(root, "empty", "migration.sql"), "");
  assert.deepEqual(checkMigrations(root), {
    count: 3,
    issues: ["empty/migration.sql is empty or invalid.", "missing/migration.sql is missing."],
  });
});

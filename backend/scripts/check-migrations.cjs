const { readdirSync, statSync } = require("node:fs");
const { join, resolve } = require("node:path");

function checkMigrations(directory) {
  const folders = readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const issues = [];
  if (!folders.length) issues.push("No migration folders were found.");
  for (const folder of folders) {
    const file = join(directory, folder, "migration.sql");
    try {
      const info = statSync(file);
      if (!info.isFile() || info.size === 0)
        issues.push(folder + "/migration.sql is empty or invalid.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      issues.push(folder + "/migration.sql is missing.");
    }
  }
  return { count: folders.length, issues };
}

if (require.main === module) {
  const directory = resolve(__dirname, "../prisma/migrations");
  try {
    const { count, issues } = checkMigrations(directory);
    if (issues.length) {
      console.error("Migration files need attention.");
      for (const issue of issues) console.error(" - " + issue);
      console.error(
        "Restore tracked SQL files from Git. Remove only confirmed empty, untracked folders.",
      );
      process.exitCode = 1;
    } else {
      console.log("Migration files checked: " + count + " folders.");
    }
  } catch (error) {
    console.error("Could not check migration folders: " + error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkMigrations };

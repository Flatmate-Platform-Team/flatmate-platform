const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const [mode, folder] = process.argv.slice(2);
const env = process.env;
function run(name, args) {
  const exe = name + (process.platform === "win32" ? ".exe" : "");
  return execFileSync(
    env.FLATTIK_PG_BIN ? path.join(env.FLATTIK_PG_BIN, exe) : exe,
    ["--no-password", ...args],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], windowsHide: true },
  );
}
async function digest(file) {
  const hash = crypto.createHash("sha256");
  for await (const block of fs.createReadStream(file)) hash.update(block);
  return hash.digest("hex");
}
async function main() {
  if (!folder || !["backup", "verify"].includes(mode) || !env.PGHOST || !env.PGUSER)
    throw Error("Set PGHOST and PGUSER and supply a snapshot directory.");
  const file = path.resolve(folder, "database.dump"),
    sum = file + ".sha256";
  if (mode === "backup") {
    if (!env.PGDATABASE || !/^[a-zA-Z0-9_-]+$/.test(env.PGDATABASE))
      throw Error("Set PGDATABASE to a database name.");
    fs.mkdirSync(folder, { mode: 0o700 });
    run("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", "--file", file]);
    fs.writeFileSync(sum, await digest(file), { flag: "wx", mode: 0o600 });
    console.log("Snapshot written. Verify on a separate local PostgreSQL instance.");
    return;
  }
  if (!["127.0.0.1", "::1"].includes(env.PGHOST) || env.PGSERVICE || env.PGHOSTADDR)
    throw Error("Use a dedicated loopback PostgreSQL server for restore testing.");
  if ((await digest(file)) !== fs.readFileSync(sum, "utf8").trim())
    throw Error("Snapshot checksum mismatch.");
  const name = "flatmate_restore_" + crypto.randomBytes(12).toString("hex");
  run("createdb", ["--maintenance-db=postgres", "--template=template0", name]);
  try {
    run("pg_restore", ["--exit-on-error", "--no-owner", "--no-privileges", "--dbname", name, file]);
    const counts = run("psql", [
      "-X",
      "-At",
      "-v",
      "ON_ERROR_STOP=1",
      "-d",
      name,
      "-c",
      'SELECT (SELECT count(*) FROM "User"), (SELECT count(*) FROM "Listing");',
    ]);
    console.log("Restored users|listings:", counts.trim());
  } finally {
    run("dropdb", ["--maintenance-db=postgres", name]);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});

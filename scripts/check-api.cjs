const DEFAULT_API_URL = "http://localhost:4000";

function parseApiOrigin(value = DEFAULT_API_URL) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("Provide an HTTP or HTTPS API origin without credentials, path or query.");
  }
  return url.origin;
}

async function checkApi(origin, fetchRequest = fetch) {
  const results = [];
  for (const [name, path] of [
    ["API", "/health/live"],
    ["Database", "/health/ready"],
  ]) {
    if (name === "Database" && !results[0].passed) {
      results.push({ name, passed: false, detail: "Skipped because the API did not respond." });
      continue;
    }
    try {
      const response = await fetchRequest(origin + path, {
        signal: AbortSignal.timeout(5000),
        redirect: "error",
      });
      results.push({
        name,
        passed: response.ok,
        detail: response.ok
          ? "Responding."
          : `HTTP ${response.status}. ${name === "Database" ? "Check the local database connection." : "Check the API address and startup output."}`,
      });
    } catch {
      results.push({
        name,
        passed: false,
        detail:
          name === "API"
            ? "Could not connect. Start the API and check its address."
            : "Could not get a readiness response. Check the API and database locally.",
      });
    }
  }
  return results;
}

async function main() {
  let origin;
  try {
    if (process.argv.length > 3) throw new Error("Too many arguments.");
    origin = parseApiOrigin(process.argv[2]);
  } catch {
    console.error("Usage: npm run check:api -- [http://localhost:4000]");
    process.exitCode = 1;
    return;
  }
  const results = await checkApi(origin);
  for (const result of results) {
    console.log(`${result.passed ? "PASS" : "FAIL"} ${result.name} — ${result.detail}`);
  }
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}

if (require.main === module) main();
module.exports = { parseApiOrigin, checkApi };

const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateCompatibility } = require("../dist/discovery/compatibility.js");

const preferences = {
  cleanliness: 0,
  sleep: 1,
  guests: 2,
  food: 0,
  noise: 1,
  personalSpace: 2,
};
const profile = { city: "Bengaluru", budgetMin: 10000, budgetMax: 15000, preferences };

test("matching saved profiles align across all eight factors", () => {
  const result = calculateCompatibility(profile, { ...profile, city: "  BENGALURU  " });
  assert.equal(result.score, 100);
  assert.equal(result.compared, 8);
  assert.equal(result.aligned, 8);
});

test("different choices and nonoverlapping budgets count as differences", () => {
  const result = calculateCompatibility(profile, {
    ...profile,
    city: "Pune",
    budgetMin: 16000,
    budgetMax: 20000,
    preferences: { ...preferences, sleep: 0 },
  });
  assert.equal(result.score, 63);
  assert.equal(result.aligned, 5);
  assert.equal(result.factors.find((factor) => factor.key === "sleep").status, "different");
});

test("missing and invalid answers are excluded, including incomplete budgets", () => {
  const result = calculateCompatibility(profile, {
    city: "Bengaluru",
    budgetMin: 10000,
    budgetMax: null,
    preferences: { cleanliness: 9, sleep: 1 },
  });
  assert.equal(result.score, 100);
  assert.equal(result.compared, 2);
  assert.equal(result.factors.find((factor) => factor.key === "budget").status, "missing");
  assert.equal(calculateCompatibility(null, null).score, null);
});

test("budget ranges touching at one endpoint overlap", () => {
  const result = calculateCompatibility(profile, {
    ...profile,
    budgetMin: 15000,
    budgetMax: 18000,
  });
  assert.equal(result.factors.find((factor) => factor.key === "budget").status, "aligned");
});

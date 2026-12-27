const { test } = require("node:test");
const assert = require("node:assert/strict");
const { listingBrowse } = require("../dist/listings/listing-browse.js");
const { ListingsController } = require("../dist/listings/listings.controller.js");

test("browse combines location, budget, bedrooms and furnishing", () => {
  const result = listingBrowse({
    city: " Pune ",
    minRent: "8000",
    maxRent: "15000",
    minBedrooms: "2",
    furnished: "false",
    sort: "rent_asc",
    offset: "30",
    limit: "30",
  });
  assert.equal(result.offset, 30);
  assert.equal(result.limit, 30);
  assert.deepEqual(result.where.monthlyRent, { gte: 8000, lte: 15000 });
  assert.deepEqual(result.where.bedrooms, { gte: 2 });
  assert.equal(result.where.furnished, false);
  assert.equal(result.where.OR[1].neighborhood.contains, "Pune");
  assert.equal(result.orderBy[0].monthlyRent, "asc");
});

test("browse defaults are stable and invalid ranges or page settings are rejected", () => {
  assert.equal(listingBrowse({}).limit, 60);
  for (const query of [
    { minRent: "200", maxRent: "100" },
    { limit: "61" },
    { offset: "-1" },
    { furnished: "maybe" },
    { sort: "other" },
    { minBedrooms: "0" },
  ]) {
    assert.throws(() => listingBrowse(query));
  }
});

test("browse returns only the requested page and signals the next offset", async () => {
  let options;
  const controller = new ListingsController(
    {},
    {
      listing: {
        findMany: async (input) => {
          options = input;
          return [{ id: "1" }, { id: "2" }, { id: "3" }];
        },
      },
    },
  );
  const result = await controller.browse({ offset: "4", limit: "2" });
  assert.equal(options.skip, 4);
  assert.equal(options.take, 3);
  assert.deepEqual(result, { listings: [{ id: "1" }, { id: "2" }], nextOffset: 6 });
});

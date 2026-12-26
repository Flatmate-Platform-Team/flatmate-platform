const { test } = require("node:test");
const assert = require("node:assert/strict");
const { listingInput } = require("../dist/listings/listing-input.js");

const valid = {
  title: "Bright shared room",
  description: "A quiet room with space for a desk.",
  city: "Pune",
  monthlyRent: "12000",
  deposit: "24000",
  bedrooms: "2",
  availableFrom: "2026-12-01",
};

test("listing details normalize optional photos and amenities", () => {
  const result = listingInput({
    ...valid,
    photoUrls: [" https://example.com/room.jpg "],
    amenities: [" Wi-Fi ", "Wi-Fi", "Kitchen"],
  });
  assert.equal(result.monthlyRent, 12000);
  assert.deepEqual(result.photoUrls, ["https://example.com/room.jpg"]);
  assert.deepEqual(result.amenities, ["Wi-Fi", "Kitchen"]);
});

test("existing listings can omit optional details", () => {
  const result = listingInput(valid);
  assert.deepEqual(result.photoUrls, []);
  assert.deepEqual(result.amenities, []);
});

test("invalid prices, dates, and photo links are rejected", () => {
  for (const change of [
    { monthlyRent: -1 },
    { availableFrom: "not a date" },
    { photoUrls: ["http://example.com/room.jpg"] },
    { amenities: Array(13).fill("Wi-Fi") },
  ])
    assert.throws(() => listingInput({ ...valid, ...change }));
});

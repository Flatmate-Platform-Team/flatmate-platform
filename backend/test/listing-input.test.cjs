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

test("area pins are approximate and can be cleared or omitted", () => {
  const pin = listingInput({ ...valid, areaPin: " 18.52123, -73.8659 " });
  assert.equal(pin.latitude, 18.52);
  assert.equal(pin.longitude, -73.87);
  assert.equal(listingInput(valid).latitude, undefined);
  assert.equal(listingInput({ ...valid, areaPin: "" }).longitude, null);
  for (const areaPin of ["91, 50", "20,181", "0,", "NaN,90", "123", {}, "1,2,3"])
    assert.throws(() => listingInput({ ...valid, areaPin }));
});

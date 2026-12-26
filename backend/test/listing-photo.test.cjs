const { test } = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { prepareListingPhoto } = require("../dist/listings/listing-photo.js");
const { listingInput } = require("../dist/listings/listing-input.js");

test("listing photos are resized and stored as JPEG", async () => {
  const input = await sharp({
    create: { width: 1800, height: 900, channels: 3, background: "#526dff" },
  })
    .png()
    .toBuffer();
  const output = await prepareListingPhoto(input);
  const metadata = await sharp(output).metadata();
  assert.equal(metadata.format, "jpeg");
  assert.equal(metadata.width, 1600);
  assert.equal(metadata.height, 800);
});

test("unsupported photo data is rejected", async () => {
  await assert.rejects(() => prepareListingPhoto(Buffer.from("not an image")));
});

test("uploaded photo references can be saved with a listing", () => {
  const url = "/listing-media/123e4567-e89b-12d3-a456-426614174000.jpg";
  const result = listingInput({
    title: "Bright shared room",
    description: "A quiet room with space for a desk.",
    city: "Pune",
    monthlyRent: 12000,
    bedrooms: 1,
    availableFrom: "2026-12-01",
    photoUrls: [url],
  });
  assert.deepEqual(result.photoUrls, [url]);
});

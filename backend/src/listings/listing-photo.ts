import { BadRequestException } from "@nestjs/common";
const sharp = require("sharp") as typeof import("sharp").default;

export async function prepareListingPhoto(buffer: Buffer) {
  try {
    const source = sharp(buffer, { limitInputPixels: 40_000_000 });
    const metadata = await source.metadata();
    if (!["jpeg", "png", "webp"].includes(metadata.format ?? "")) throw new Error();
    return await source
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    throw new BadRequestException("Choose a JPEG, PNG, or WebP photo.");
  }
}

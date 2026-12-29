const sharp = require("sharp");
const { resolve } = require("node:path");
const { mkdirSync } = require("node:fs");
const root = resolve(__dirname, "..");
const mark = resolve(root, "design/brand-mark.svg");
const folder = resolve(root, "apps/mobile/assets");
mkdirSync(folder, { recursive: true });
const blue = "#304ffe";
async function generate() {
  const icon = sharp(mark).flatten({ background: blue });
  await icon.clone().png().toFile(resolve(folder, "icon.png"));
  await icon.clone().resize(64).png().toFile(resolve(root, "apps/web/src/app/icon.png"));
  await icon.clone().resize(180).png().toFile(resolve(root, "apps/web/src/app/apple-icon.png"));
  await sharp(mark)
    .resize(624)
    .extend({ top: 200, bottom: 200, left: 200, right: 200, background: "#00000000" })
    .png()
    .toFile(resolve(folder, "adaptive-foreground.png"));
}
generate().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

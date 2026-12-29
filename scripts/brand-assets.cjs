const sharp = require("sharp");
const { resolve } = require("node:path");
const { mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const root = resolve(__dirname, "..");
const mobile = resolve(root, "apps/mobile/assets");
const web = resolve(root, "apps/web/public");
for (const folder of [mobile, web]) mkdirSync(folder, { recursive: true });
function source(file) {
  return readFileSync(resolve(root, "design", file), "utf8")
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");
}
const mark = source("brand-mark.svg");
const wordmark = '<g fill="#000000">' + source("wordmark.svg") + "</g>";
function svg(width, height, body) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    width +
    " " +
    height +
    '" width="' +
    width * 4 +
    '" height="' +
    height * 4 +
    '" fill="white">' +
    body +
    "</svg>"
  );
}
async function generate() {
  const square = svg(80, 80, mark.replace('rx="27"', 'rx="0"'));
  const icon = sharp(Buffer.from(square), { density: 288 })
    .resize(1024)
    .flatten({ background: "#306ff5" });
  await icon.clone().png().toFile(resolve(mobile, "icon.png"));
  await icon.clone().resize(180).png().toFile(resolve(root, "apps/web/src/app/apple-icon.png"));
  await sharp(resolve(root, "design/brand-mark.svg"))
    .resize(64)
    .png()
    .toFile(resolve(root, "apps/web/src/app/icon.png"));
  await sharp(Buffer.from(svg(80, 80, mark.slice(mark.indexOf("<path")))), { density: 288 })
    .resize(800)
    .extend({ top: 112, bottom: 112, left: 112, right: 112, background: "#00000000" })
    .png()
    .toFile(resolve(mobile, "adaptive-foreground.png"));
  const stacked = svg(
    250,
    182,
    '<rect width="250" height="182" rx="22" fill="white"/><g transform="translate(17.5 12.74) scale(.86)"><g transform="translate(85 1)">' +
      mark +
      '</g><g transform="translate(0 106)">' +
      wordmark +
      "</g></g>",
  );
  const horizontal = svg(
    362,
    80,
    '<rect width="362" height="80" rx="19" fill="white"/><g transform="translate(24.7 5.6) scale(.86)">' +
      mark +
      '<g transform="translate(107 3)">' +
      wordmark +
      "</g></g>",
  );
  for (const [name, content] of [
    ["flattik", horizontal],
    ["flattik-stacked", stacked],
  ]) {
    writeFileSync(resolve(web, name + ".svg"), content + "\n");
    await sharp(Buffer.from(content))
      .png()
      .toFile(resolve(mobile, name + ".png"));
  }
}
generate().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

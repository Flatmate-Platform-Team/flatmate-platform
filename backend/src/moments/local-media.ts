import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";

const filename = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(webp|mp4)$/;
const secret = randomBytes(32);
const ttl = 300000;
function invalid(): never {
  throw new NotFoundException("Moment media unavailable.");
}
function root() {
  return resolve(process.env.MOMENTS_LOCAL_DIR || "storage/moments");
}
function name(key: string) {
  const file = key.slice("local:v1/".length);
  if (!key.startsWith("local:v1/") || !filename.test(file)) invalid();
  return file;
}
export function useLocalMoments() {
  const mode = process.env.MOMENTS_STORAGE;
  const dev = [undefined, "development", "test"].includes(process.env.NODE_ENV);
  return dev && (mode === "local" || (!mode && !process.env.MOMENTS_S3_REGION?.trim()));
}
export async function writeLocal(key: string, bytes: Buffer) {
  const file = name(key);
  await mkdir(root(), { recursive: true, mode: 0o700 });
  await writeFile(join(root(), file), bytes, { flag: "wx", mode: 0o600 });
}
export async function removeLocal(key: string) {
  await unlink(join(root(), name(key))).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
}
function sign(file: string, expires: string) {
  return createHmac("sha256", secret)
    .update(file + "/" + expires)
    .digest("base64url");
}
export function localUrl(key: string) {
  const file = name(key),
    expires = String(Date.now() + ttl);
  return "/moment-media/" + expires + "/" + sign(file, expires) + "/" + file;
}
@Controller("moment-media")
export class LocalMediaController {
  @Get(":expires/:signature/:file")
  read(
    @Param("expires") expires: string,
    @Param("signature") signature: string,
    @Param("file") file: string,
    @Res() res: Response,
  ) {
    if (
      !filename.test(file) ||
      !/^\d{13}$/.test(expires) ||
      Number(expires) <= Date.now() ||
      !/^[a-zA-Z0-9_-]{43}$/.test(signature) ||
      !timingSafeEqual(Buffer.from(signature), Buffer.from(sign(file, expires)))
    )
      invalid();
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.sendFile(file, { root: root(), dotfiles: "deny", cacheControl: false }, (err) => {
      if (err && !res.headersSent)
        res.status((err as { status?: number }).status === 416 ? 416 : 404).end();
    });
  }
}

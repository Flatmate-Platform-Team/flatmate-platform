import { writeLocal, localUrl, removeLocal, useLocalMoments } from "./local-media";
import {
  NotFoundException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ffmpegPath = require("ffmpeg-static") as string | null;
const sharp = require("sharp") as typeof import("sharp").default;

@Injectable()
export class MomentsStorageService {
  private client?: S3Client;
  async sanitize(buffer: Buffer, type: string, filter: string) {
    if (type.startsWith("image/")) {
      try {
        let image = sharp(buffer, { limitInputPixels: 40_000_000 })
          .rotate()
          .resize({ width: 1920, height: 1920, fit: "inside", withoutEnlargement: true });
        if (filter === "mono") image = image.grayscale();
        if (filter === "warm")
          image = image
            .modulate({ saturation: 1.08, brightness: 1.02 })
            .tint({ r: 255, g: 235, b: 208 });
        return {
          buffer: await image.webp({ quality: 86, effort: 4 }).toBuffer(),
          contentType: "image/webp",
        };
      } catch {
        throw new BadRequestException(
          "This image could not be processed. Choose a JPEG, PNG, or WebP photo.",
        );
      }
    }
    return { buffer: await this.sanitizeVideo(buffer), contentType: "video/mp4" };
  }
  async put(key: string, buffer: Buffer, contentType: string) {
    if (key.startsWith("local:v1/")) {
      if (!useLocalMoments())
        throw new ServiceUnavailableException("Local Moment uploads are disabled.");
      return writeLocal(key, buffer);
    }
    await this.s3().send(
      new PutObjectCommand({
        Bucket: this.bucket(),
        Key: key,
        Body: buffer,
        ContentLength: buffer.length,
        ContentType: contentType,
        CacheControl: "private, no-store",
        ServerSideEncryption: "AES256",
      }),
    );
  }
  async readListingPhoto(key: string) {
    if (!key.startsWith("listing-photos/")) throw new NotFoundException("Photo not found.");
    try {
      const result = await this.s3().send(
        new GetObjectCommand({ Bucket: this.bucket(), Key: key }),
        { abortSignal: AbortSignal.timeout(10000) },
      );
      if (
        !result.Body ||
        !result.ContentLength ||
        result.ContentLength > 8 * 1024 * 1024 ||
        result.ContentType !== "image/jpeg"
      ) {
        if (result.Body && "destroy" in result.Body) result.Body.destroy();
        throw new Error("Invalid listing object");
      }
      return Buffer.from(await result.Body.transformToByteArray());
    } catch (e) {
      if ((e as Error).name === "NoSuchKey") throw new NotFoundException("Photo not found.");
      throw new ServiceUnavailableException("Photo storage unavailable.");
    }
  }
  async readUrl(key: string) {
    if (key.startsWith("local:v1/")) return localUrl(key);
    return getSignedUrl(this.s3(), new GetObjectCommand({ Bucket: this.bucket(), Key: key }), {
      expiresIn: 300,
    });
  }
  async remove(key: string) {
    if (key.startsWith("local:v1/")) return removeLocal(key);
    await this.s3().send(new DeleteObjectCommand({ Bucket: this.bucket(), Key: key }));
  }
  private bucket() {
    const value = process.env.MOMENTS_S3_BUCKET?.trim();
    if (!value)
      throw new ServiceUnavailableException("Private Moment storage is not configured on the API.");
    return value;
  }
  private s3() {
    if (this.client) return this.client;
    const region = process.env.MOMENTS_S3_REGION?.trim();
    if (!region)
      throw new ServiceUnavailableException("Moment storage region is not configured on the API.");
    this.client = new S3Client({
      region,
      ...(process.env.MOMENTS_S3_ENDPOINT?.trim()
        ? { endpoint: process.env.MOMENTS_S3_ENDPOINT.trim() }
        : {}),
      forcePathStyle: process.env.MOMENTS_S3_FORCE_PATH_STYLE === "true",
    });
    return this.client;
  }
  private async sanitizeVideo(buffer: Buffer) {
    if (!ffmpegPath)
      throw new ServiceUnavailableException("Video processing is unavailable on this API host.");
    const dir = await mkdtemp(join(tmpdir(), "flatmate-moment-"));
    const input = join(dir, "input-media");
    const output = join(dir, "clean.mp4");
    try {
      await writeFile(input, buffer, { flag: "wx" });
      const probe = await this.ffmpeg(["-hide_banner", "-i", input, "-f", "null", "-"]);
      const match = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(probe);
      if (!match) throw new BadRequestException("Choose a valid MP4 or MOV video.");
      const seconds = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
      if (seconds < 0.5 || seconds > 30)
        throw new BadRequestException("Videos must be between half a second and 30 seconds.");
      await this.ffmpeg([
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        input,
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "25",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        output,
      ]);
      const clean = await readFile(output);
      if (clean.length > 50 * 1024 * 1024)
        throw new BadRequestException("The processed video exceeds 50 MB.");
      return clean;
    } finally {
      await rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }
  private ffmpeg(args: string[]) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(ffmpegPath!, args, {
        windowsHide: true,
        stdio: ["ignore", "ignore", "pipe"],
      });
      const stderr: Buffer[] = [];
      let bytes = 0;
      const timeout = setTimeout(() => child.kill("SIGKILL"), 60_000);
      child.stderr.on("data", (chunk: Buffer) => {
        if (bytes < 262_144) {
          stderr.push(chunk);
          bytes += chunk.length;
        }
      });
      child.once("error", (error) => {
        clearTimeout(timeout);
        reject(new ServiceUnavailableException(`Video processing failed: ${error.message}`));
      });
      child.once("close", (code) => {
        clearTimeout(timeout);
        const outputText = Buffer.concat(stderr).toString("utf8");
        if (code === 0) resolve(outputText);
        else
          reject(
            new BadRequestException(
              "This video could not be processed. Choose a valid MP4 or MOV clip.",
            ),
          );
      });
    });
  }
}

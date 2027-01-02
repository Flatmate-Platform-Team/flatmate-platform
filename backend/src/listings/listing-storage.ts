import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { readFile, unlink, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { MomentsStorageService } from "../moments/moments-storage.service";

const validId = /^(?:avatar-)?[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.jpg$/i;
const maxBytes = 32 * 1024 * 1024;
const maxEntries = 256;
const lifetime = 60_000;

@Injectable()
export class ListingStorage {
  private readonly directory = resolve(process.env.LISTING_MEDIA_DIR || "storage/listings");
  private readonly cloud = process.env.LISTING_STORAGE === "s3";
  private readonly cache = new Map<string, { data: Buffer; expires: number }>();
  private readonly pending = new Map<string, Promise<Buffer>>();
  private bytes = 0;
  constructor(private readonly objects: MomentsStorageService) {
    if (process.env.LISTING_STORAGE && !["s3", "local"].includes(process.env.LISTING_STORAGE))
      throw new Error("Choose local or s3 for LISTING_STORAGE.");
    if (
      this.cloud &&
      (!process.env.MOMENTS_S3_BUCKET?.trim() || !process.env.MOMENTS_S3_REGION?.trim())
    )
      throw new Error("S3 listing storage needs a bucket and region.");
  }
  private key(id: string) {
    if (!validId.test(id)) throw new NotFoundException("Photo not found.");
    return "listing-photos/" + id;
  }
  async put(id: string, data: Buffer) {
    const key = this.key(id);
    if (this.cloud) await this.objects.put(key, data, "image/jpeg");
    else {
      await mkdir(this.directory, { recursive: true });
      await writeFile(join(this.directory, id), data, { flag: "wx" });
    }
  }
  private async load(id: string, key: string) {
    try {
      // Existing local photos remain readable when S3 is enabled.
      return await readFile(join(this.directory, id));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT")
        throw new ServiceUnavailableException("Photo storage unavailable.");
      if (!this.cloud) throw new NotFoundException("Photo not found.");
    }
    return this.objects.readListingPhoto(key);
  }
  private forget(id: string) {
    const old = this.cache.get(id);
    if (old) {
      this.bytes -= old.data.byteLength;
      this.cache.delete(id);
    }
  }
  async read(id: string) {
    const key = this.key(id);
    const hit = this.cache.get(id);
    if (hit && hit.expires > Date.now()) {
      this.cache.delete(id);
      this.cache.set(id, hit);
      return hit.data;
    }
    this.forget(id);
    const existing = this.pending.get(id);
    if (existing) return existing;
    if (this.pending.size >= 64)
      throw new ServiceUnavailableException("Photo storage busy. Try again.");
    const request = this.load(id, key);
    this.pending.set(id, request);
    try {
      const data = await request;
      if (this.pending.get(id) === request && data.length <= maxBytes) {
        while (this.cache.size >= maxEntries || this.bytes + data.length > maxBytes)
          this.forget(this.cache.keys().next().value!);
        this.cache.set(id, { data, expires: Date.now() + lifetime });
        this.bytes += data.length;
      }
      return data;
    } finally {
      if (this.pending.get(id) === request) this.pending.delete(id);
    }
  }
  async remove(id: string) {
    const key = this.key(id);
    await unlink(join(this.directory, id)).catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    if (this.cloud) await this.objects.remove(key);
    this.pending.delete(id);
    this.forget(id);
  }
}

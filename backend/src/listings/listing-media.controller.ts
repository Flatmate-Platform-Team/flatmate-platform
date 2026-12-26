import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { AuthService } from "../auth/auth.service";
import { prepareListingPhoto } from "./listing-photo";

const photoId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/i;
function mediaDirectory() {
  return resolve(process.env.LISTING_MEDIA_DIR || join(process.cwd(), "storage", "listings"));
}

@Controller("listing-media")
export class ListingMediaController {
  constructor(private readonly auth: AuthService) {}

  @Post()
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: 6 * 1024 * 1024, files: 1 } }))
  async upload(@Req() req: Request, @UploadedFile() file?: Express.Multer.File) {
    await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (!file?.buffer?.length) throw new BadRequestException("Choose a photo to upload.");
    const image = await prepareListingPhoto(file.buffer);
    const id = randomUUID() + ".jpg";
    const directory = mediaDirectory();
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, id), image);
    return { url: "/listing-media/" + id };
  }

  @Get(":id")
  async image(@Param("id") id: string) {
    if (!photoId.test(id)) throw new NotFoundException("Photo not found.");
    let image: Buffer;
    try {
      image = await readFile(join(mediaDirectory(), id));
    } catch {
      throw new NotFoundException("Photo not found.");
    }
    return new StreamableFile(image, { type: "image/jpeg" });
  }
}

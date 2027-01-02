import {
  BadRequestException,
  NotFoundException,
  Controller,
  Get,
  Header,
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
import { ListingStorage } from "./listing-storage";
import { AuthService } from "../auth/auth.service";
import { prepareListingPhoto } from "./listing-photo";

@Controller("listing-media")
export class ListingMediaController {
  constructor(
    private readonly auth: AuthService,
    private readonly storage: ListingStorage,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: 6 * 1024 * 1024, files: 1 } }))
  async upload(@Req() req: Request, @UploadedFile() file?: Express.Multer.File) {
    await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (!file?.buffer?.length) throw new BadRequestException("Choose a photo to upload.");
    const image = await prepareListingPhoto(file.buffer);
    const id = randomUUID() + ".jpg";
    await this.storage.put(id, image);
    return { url: "/listing-media/" + id };
  }

  @Get(":id")
  @Header("Cache-Control", "private, max-age=60")
  async image(@Param("id") id: string) {
    if (/^avatar-/i.test(id)) throw new NotFoundException();
    return new StreamableFile(await this.storage.read(id), { type: "image/jpeg" });
  }
}

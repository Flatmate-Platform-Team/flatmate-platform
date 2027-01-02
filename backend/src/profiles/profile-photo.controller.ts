import {
  BadRequestException,
  CanActivate,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  Header,
  Injectable,
  NotFoundException,
  Param,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { randomUUID } from "node:crypto";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { AuthRateLimitService } from "../auth/auth-rate-limit.service";
import { ListingStorage } from "../listings/listing-storage";
import { PrismaService } from "../prisma/prisma.service";
const sharp = require("sharp") as typeof import("sharp").default;
type PhotoRequest = Request & { photoOwner: string };
@Injectable()
export class PhotoGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly limits: AuthRateLimitService,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<PhotoRequest>();
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    await this.limits.consume({
      scope: "profile-photo",
      ip: req.ip ?? "unknown",
      identifier: user.id,
      ipLimit: 80,
      accountLimit: 20,
    });
    req.photoOwner = user.id;
    return true;
  }
}

export async function squarePhoto(bytes: Buffer) {
  try {
    const image = sharp(bytes, { limitInputPixels: 40000000 });
    const meta = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(meta.format ?? "") || (meta.pages ?? 1) > 1)
      throw Error();
    return await image
      .rotate()
      .resize(512, 512, { fit: "cover", position: "centre" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    throw new BadRequestException("Choose a JPEG, PNG or WebP photo up to 6 MB.");
  }
}

@Controller()
export class ProfilePhotoController {
  constructor(
    private readonly db: PrismaService,
    private readonly files: ListingStorage,
  ) {}
  private async replace(userId: string, avatarUrl: string | null) {
    return this.db.$transaction(async (tx) => {
      // Serialize changes so concurrent edits cannot leave a superseded photo untracked.
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id"=${userId} FOR UPDATE`;
      const old = await tx.profile.findUnique({ where: { userId }, select: { avatarUrl: true } });
      if (avatarUrl || old)
        await tx.profile.upsert({
          where: { userId },
          create: { userId, avatarUrl },
          update: { avatarUrl },
        });
      if (old?.avatarUrl?.startsWith("/profile-photos/")) {
        await tx.$executeRaw`INSERT INTO "AccountMediaCleanup" ("key","kind") VALUES (${old.avatarUrl},'avatar') ON CONFLICT DO NOTHING`;
      }
      return { avatarUrl };
    });
  }
  @Put("profiles/me/photo")
  @UseGuards(PhotoGuard)
  @UseInterceptors(
    FileInterceptor("photo", { limits: { files: 1, fileSize: 6 * 1024 * 1024, fields: 0 } }),
  )
  async upload(@Req() req: PhotoRequest, @UploadedFile() file?: Express.Multer.File) {
    if (!file?.buffer?.length) throw new BadRequestException("Choose a profile photo.");
    const data = await squarePhoto(file.buffer);
    const id = "avatar-" + randomUUID() + ".jpg";
    await this.files.put(id, data);
    try {
      return await this.replace(req.photoOwner, "/profile-photos/" + id);
    } catch (error) {
      await this.files.remove(id).catch(() => undefined);
      throw error;
    }
  }
  @Delete("profiles/me/photo")
  @UseGuards(PhotoGuard)
  remove(@Req() req: PhotoRequest) {
    return this.replace(req.photoOwner, null);
  }
  @Get("profile-photos/:id")
  @Header("Cache-Control", "private, no-store")
  async image(@Param("id") id: string) {
    if (!/^avatar-[a-f0-9-]{36}\.jpg$/.test(id)) throw new NotFoundException();
    const active = await this.db.profile.findFirst({
      where: { avatarUrl: "/profile-photos/" + id, user: { status: { not: "SUSPENDED" } } },
      select: { id: true },
    });
    if (!active) throw new NotFoundException();
    return new StreamableFile(await this.files.read(id), { type: "image/jpeg" });
  }
}

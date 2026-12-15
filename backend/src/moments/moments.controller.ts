import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request } from "express";
import { memoryStorage } from "multer";
import { AuthService } from "../auth/auth.service";
import { MomentsService } from "./moments.service";
import { PrismaService } from "../prisma/prisma.service";
import { MomentUploadGuard } from "./moment-upload.guard";

@Controller("moments")
export class MomentsController {
  constructor(
    private readonly auth: AuthService,
    private readonly moments: MomentsService,
  ) {}
  private user(req: Request) {
    return this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
  }
  @Get("feed") async feed(@Req() req: Request) {
    return this.moments.feed((await this.user(req)).id);
  }
  @Get("mine") async mine(@Req() req: Request) {
    return this.moments.mine((await this.user(req)).id);
  }
  @Get("memories") async memories(@Req() req: Request) {
    return this.moments.memories((await this.user(req)).id);
  }
  @Get("settings") async settings(@Req() req: Request) {
    return this.moments.getPrivacy((await this.user(req)).id);
  }
  @Patch("settings") async updateSettings(@Req() req: Request, @Body() body: any) {
    return this.moments.setPrivacy((await this.user(req)).id, body.momentsPublic);
  }
  @Get("profile/:userId") async profile(@Req() req: Request, @Param("userId") userId: string) {
    return this.moments.profile((await this.user(req)).id, userId);
  }
  @Get(":id/memory") async memory(@Req() req: Request, @Param("id") id: string) {
    return this.moments.get((await this.user(req)).id, id, true);
  }
  @UseGuards(MomentUploadGuard)
  @UseInterceptors(
    FileInterceptor("media", {
      storage: memoryStorage(),
      limits: { fileSize: 50 * 1024 * 1024, files: 1, fields: 8, parts: 9 },
    }),
  )
  @Post()
  async create(@Req() req: Request, @UploadedFile() file: any, @Body() body: any) {
    return this.moments.create((await this.user(req)).id, file, body);
  }
  @Get(":id/analytics") async analytics(@Req() req: Request, @Param("id") id: string) {
    return this.moments.analytics((await this.user(req)).id, id);
  }
  @Get(":id/replies") async replies(@Req() req: Request, @Param("id") id: string) {
    return this.moments.replies((await this.user(req)).id, id);
  }
  @Get(":id") async get(@Req() req: Request, @Param("id") id: string) {
    return this.moments.get((await this.user(req)).id, id);
  }
  @Post(":id/views") async view(@Req() req: Request, @Param("id") id: string) {
    return this.moments.view((await this.user(req)).id, id);
  }
  @Post(":id/reactions") async react(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    return this.moments.react((await this.user(req)).id, id, body.emoji);
  }
  @Delete(":id/reactions") async removeReaction(@Req() req: Request, @Param("id") id: string) {
    return this.moments.removeReaction((await this.user(req)).id, id);
  }
  @Post(":id/replies") async addReply(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    return this.moments.addReply((await this.user(req)).id, id, body.body);
  }
  @Post(":id/save") async save(@Req() req: Request, @Param("id") id: string) {
    return this.moments.save((await this.user(req)).id, id);
  }
  @Delete(":id/save") async unsave(@Req() req: Request, @Param("id") id: string) {
    return this.moments.unsave((await this.user(req)).id, id);
  }
  @Delete(":id") async delete(@Req() req: Request, @Param("id") id: string) {
    return this.moments.delete((await this.user(req)).id, id);
  }
  @Post(":id/report") async report(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    return this.moments.report((await this.user(req)).id, id, body.reason);
  }
}

@Controller("notifications")
export class NotificationsController {
  constructor(
    private readonly auth: AuthService,
    private readonly moments: MomentsService,
  ) {}
  @Get() async list(@Req() req: Request) {
    return this.moments.notifications(
      (await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization)).id,
    );
  }
  @Patch(":id/read") async read(@Req() req: Request, @Param("id") id: string) {
    return this.moments.markRead(
      (await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization)).id,
      id,
    );
  }
}

@Controller("users")
export class UserBlocksController {
  constructor(
    private readonly auth: AuthService,
    private readonly moments: MomentsService,
    private readonly prisma: PrismaService,
  ) {}
  @Get("blocks") async list(@Req() req: Request) {
    return this.moments.listBlocked(
      (await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization)).id,
    );
  }
  @Post(":userId/block") async block(@Req() req: Request, @Param("userId") id: string) {
    return this.moments.block(
      (await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization)).id,
      id,
    );
  }
  @Delete(":userId/block") async unblock(@Req() req: Request, @Param("userId") id: string) {
    return this.moments.unblock(
      (await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization)).id,
      id,
    );
  }

  @Post(":userId/report") async report(
    @Req() req: Request,
    @Param("userId") targetId: string,
    @Body() body: { reason?: unknown },
  ) {
    const reporter = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 3 || reason.length > 300) {
      throw new BadRequestException("Explain the issue in 3 to 300 characters.");
    }
    if (reporter.id === targetId) {
      throw new BadRequestException("You can’t report your own profile.");
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });
    if (!target) throw new BadRequestException("This profile is no longer available.");

    const db = this.prisma as any;
    const report = await db.userReport.upsert({
      where: { reporterId_targetId: { reporterId: reporter.id, targetId } },
      create: { reporterId: reporter.id, targetId, reason },
      update: { reason, status: "OPEN" },
      select: { id: true, status: true, createdAt: true },
    });
    return { success: true, report };
  }
}

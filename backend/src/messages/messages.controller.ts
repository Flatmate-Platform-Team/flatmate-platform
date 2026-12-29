import { Optional } from "@nestjs/common";
import { DeviceAlerts } from "../moments/device-alerts";
import { FileInterceptor } from "@nestjs/platform-express";
import { prepareListingPhoto } from "../listings/listing-photo";
import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  Header,
  UploadedFile,
  UseInterceptors,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthRateLimitService } from "../auth/auth-rate-limit.service";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { splitMessagePage } from "./message-page";

type InboxRow = {
  matchId: string;
  personId: string;
  displayName: string;
  city: string | null;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastMessageAt: Date | null;
  unreadCount: number;
  matchedAt: Date;
};

type MessageRow = {
  hasPhoto: boolean;
  readAt?: Date | null;
  id: string;
  matchId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: Date;
};

@Controller("messages")
export class MessagesController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly rateLimits: AuthRateLimitService,
    @Optional() private readonly alerts?: DeviceAlerts,
  ) {}

  @Get()
  async inbox(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.prisma.$queryRaw<InboxRow[]>`
      SELECT m."id" AS "matchId", peer."id" AS "personId", peer."displayName",
        profile."city", profile."avatarUrl", latest."body" AS "lastMessage",
        latest."createdAt" AS "lastMessageAt", m."createdAt" AS "matchedAt",
        (SELECT COUNT(*)::int FROM "Message" unread
          WHERE unread."matchId" = m."id" AND unread."senderId" <> ${user.id}
            AND unread."readAt" IS NULL) AS "unreadCount"
      FROM "Match" m
      JOIN "User" peer ON peer."id" = CASE
        WHEN m."firstUserId" = ${user.id} THEN m."secondUserId" ELSE m."firstUserId" END
      LEFT JOIN "Profile" profile ON profile."userId" = peer."id"
      LEFT JOIN LATERAL (
        SELECT msg."body", msg."createdAt" FROM "Message" msg
        WHERE msg."matchId" = m."id"
        ORDER BY msg."createdAt" DESC, msg."id" DESC LIMIT 1
      ) latest ON TRUE
      WHERE (m."firstUserId" = ${user.id} OR m."secondUserId" = ${user.id})
        AND peer."status" <> 'SUSPENDED'
        AND NOT EXISTS (
          SELECT 1 FROM "Block" b WHERE
            (b."blockerId" = ${user.id} AND b."blockedUserId" = peer."id") OR
            (b."blockedUserId" = ${user.id} AND b."blockerId" = peer."id")
        )
      ORDER BY latest."createdAt" DESC NULLS LAST, m."createdAt" DESC
    `;
    return {
      conversations: rows.map((row) => ({
        matchId: row.matchId,
        matchedAt: row.matchedAt,
        unreadCount: row.unreadCount,
        person: {
          id: row.personId,
          displayName: row.displayName,
          city: row.city,
          avatarUrl: row.avatarUrl,
        },
        lastMessage:
          row.lastMessage && row.lastMessageAt
            ? { body: row.lastMessage, createdAt: row.lastMessageAt }
            : null,
      })),
    };
  }

  @Get(":matchId")
  async history(
    @Req() req: Request,
    @Param("matchId") matchId: string,
    @Query("before") before?: string,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const person = await this.assertAvailableMatch(matchId, user.id);
    const messages = await this.prisma.$queryRaw<MessageRow[]>`
      SELECT msg."id", msg."matchId", msg."senderId", sender."displayName" AS "senderName",
        msg."body", msg."createdAt", msg."readAt", msg."photo" IS NOT NULL AS "hasPhoto"
      FROM "Message" msg
      JOIN "User" sender ON sender."id" = msg."senderId"
      WHERE msg."matchId" = ${matchId}
        AND (${before ?? null}::text IS NULL OR (msg."createdAt", msg."id") < (
          SELECT cursor."createdAt", cursor."id" FROM "Message" cursor
          WHERE cursor."id" = ${before ?? null} AND cursor."matchId" = ${matchId}
        ))
      ORDER BY msg."createdAt" DESC, msg."id" DESC
      LIMIT 51
    `;
    if (!before && messages.some((row) => row.senderId !== user.id && !row.readAt)) {
      await this.prisma.$executeRaw`
        UPDATE "Message" SET "readAt" = NOW()
        WHERE "matchId" = ${matchId} AND "senderId" <> ${user.id} AND "readAt" IS NULL
          AND ("createdAt", "id") <= (${messages[0].createdAt}, ${messages[0].id})
      `;
    }
    const page = splitMessagePage(messages);
    return {
      person,
      nextCursor: page.nextCursor,
      messages: page.messages.map(({ readAt: _readAt, ...message }) => ({
        ...message,
        isMine: message.senderId === user.id,
      })),
    };
  }

  @Get(":matchId/photos/:id")
  @Header("Cache-Control", "private, no-store")
  async photo(@Req() req: Request, @Param("matchId") matchId: string, @Param("id") id: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    await this.assertAvailableMatch(matchId, user.id);
    const [row] = await this.prisma.$queryRaw<
      { photo: Uint8Array }[]
    >`SELECT "photo" FROM "Message" WHERE "matchId" = ${matchId} AND "id" = ${id} AND "photo" IS NOT NULL`;
    if (!row) throw new NotFoundException("Photo unavailable.");
    return { data: "data:image/jpeg;base64," + Buffer.from(row.photo).toString("base64") };
  }

  @Post(":matchId")
  @UseInterceptors(
    FileInterceptor("photo", { limits: { fileSize: 6 * 1024 * 1024, files: 1, fields: 2 } }),
  )
  async send(
    @Req() req: Request,
    @Param("matchId") matchId: string,
    @Body() input: Record<string, unknown>,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const caption = typeof input?.body === "string" ? input.body.trim() : "";
    const body = caption || (file ? "Photo" : "");
    if (!body || body.length > 2000)
      throw new BadRequestException("Write a message up to 2,000 characters long.");
    const peer = await this.assertAvailableMatch(matchId, user.id);
    await this.rateLimits.consume({
      scope: "messages",
      ip: req.ip ?? "unknown",
      identifier: user.id,
      ipLimit: 300,
      accountLimit: 60,
      windowMs: 60_000,
    });

    const clientId = typeof input.clientId === "string" ? input.clientId : null;
    if (
      clientId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientId)
    )
      throw new BadRequestException("Invalid message reference.");
    const id = clientId ? user.id + ":" + clientId : randomUUID();
    const photo = file ? await prepareListingPhoto(file.buffer) : null;
    const inserted = await this.prisma.$executeRaw`
      INSERT INTO "Message" ("id", "matchId", "senderId", "body","photo")
      VALUES (${id}, ${matchId}, ${user.id}, ${body},${photo}::bytea)
      ON CONFLICT ("id") DO NOTHING
    `;
    const rows = await this.prisma.$queryRaw<MessageRow[]>`
      SELECT "id", "matchId", "senderId", ${user.displayName}::text AS "senderName", "body", "createdAt","photo" IS NOT NULL AS "hasPhoto"
      FROM "Message" WHERE "id" = ${id} AND "matchId" = ${matchId} AND "senderId" = ${user.id}
    `;
    if (!rows.length || rows[0].body !== body || Boolean(rows[0].hasPhoto) !== Boolean(photo))
      throw new BadRequestException("This message reference was already used.");
    if (inserted) void this.alerts?.send(peer.id, "messages").catch(() => undefined);
    return { message: { ...rows[0], isMine: true } };
  }

  private async assertAvailableMatch(matchId: string, userId: string) {
    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        displayName: string;
        city: string | null;
        avatarUrl: string | null;
      }[]
    >`
      SELECT peer."id", peer."displayName", profile."city", profile."avatarUrl" FROM "Match" m
      JOIN "User" peer ON peer."id" = CASE
        WHEN m."firstUserId" = ${userId} THEN m."secondUserId" ELSE m."firstUserId" END
      LEFT JOIN "Profile" profile ON profile."userId" = peer."id"
      WHERE m."id" = ${matchId}
        AND (m."firstUserId" = ${userId} OR m."secondUserId" = ${userId})
        AND peer."status" <> 'SUSPENDED'
        AND NOT EXISTS (
          SELECT 1 FROM "Block" b WHERE
            (b."blockerId" = ${userId} AND b."blockedUserId" = peer."id") OR
            (b."blockedUserId" = ${userId} AND b."blockerId" = peer."id")
        )
      LIMIT 1
    `;
    if (!rows.length) throw new NotFoundException("This match is unavailable for messaging.");
    return rows[0];
  }
}

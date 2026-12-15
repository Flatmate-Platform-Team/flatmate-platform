import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthRateLimitService } from "../auth/auth-rate-limit.service";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";

type InboxRow = {
  matchId: string;
  personId: string;
  displayName: string;
  city: string | null;
  avatarUrl: string | null;
  lastMessage: string | null;
  lastMessageAt: Date | null;
};

type MessageRow = {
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
  ) {}

  @Get()
  async inbox(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.prisma.$queryRaw<InboxRow[]>`
      SELECT m."id" AS "matchId", peer."id" AS "personId", peer."displayName",
        profile."city", profile."avatarUrl", latest."body" AS "lastMessage",
        latest."createdAt" AS "lastMessageAt"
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
      LIMIT 100
    `;
    return {
      conversations: rows.map((row) => ({
        matchId: row.matchId,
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
  async history(@Req() req: Request, @Param("matchId") matchId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    await this.assertAvailableMatch(matchId, user.id);
    const messages = await this.prisma.$queryRaw<MessageRow[]>`
      SELECT msg."id", msg."matchId", msg."senderId", sender."displayName" AS "senderName",
        msg."body", msg."createdAt"
      FROM "Message" msg
      JOIN "User" sender ON sender."id" = msg."senderId"
      WHERE msg."matchId" = ${matchId}
      ORDER BY msg."createdAt" DESC, msg."id" DESC
      LIMIT 100
    `;
    return {
      messages: messages
        .reverse()
        .map((message) => ({ ...message, isMine: message.senderId === user.id })),
    };
  }

  @Post(":matchId")
  async send(
    @Req() req: Request,
    @Param("matchId") matchId: string,
    @Body() input: Record<string, unknown>,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const body = typeof input?.body === "string" ? input.body.trim() : "";
    if (!body || body.length > 2000)
      throw new BadRequestException("Write a message up to 2,000 characters long.");
    await this.assertAvailableMatch(matchId, user.id);
    this.rateLimits.consume({
      scope: "messages",
      ip: req.ip ?? "unknown",
      identifier: user.id,
      ipLimit: 300,
      accountLimit: 60,
      windowMs: 60_000,
    });

    const id = randomUUID();
    const rows = await this.prisma.$queryRaw<MessageRow[]>`
      INSERT INTO "Message" ("id", "matchId", "senderId", "body")
      VALUES (${id}, ${matchId}, ${user.id}, ${body})
      RETURNING "id", "matchId", "senderId", ${user.displayName}::text AS "senderName", "body", "createdAt"
    `;
    return { message: { ...rows[0], isMine: true } };
  }

  private async assertAvailableMatch(matchId: string, userId: string) {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT m."id" FROM "Match" m
      JOIN "User" peer ON peer."id" = CASE
        WHEN m."firstUserId" = ${userId} THEN m."secondUserId" ELSE m."firstUserId" END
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
  }
}

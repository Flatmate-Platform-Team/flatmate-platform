import { Controller, Get, Header, NotFoundException, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { AuthRateLimitService } from "../auth/auth-rate-limit.service";
import { DeviceAlerts } from "../moments/device-alerts";
import { PrismaService } from "../prisma/prisma.service";

@Controller("listings")
export class ListingRequestsController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly limits: AuthRateLimitService,
    private readonly alerts: DeviceAlerts,
  ) {}

  private async context(req: Request, id: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const home = await this.db.listing.findFirst({
      where: {
        id,
        status: "ACTIVE",
        reviewStatus: { in: ["APPROVED", "LEGACY"] },
        owner: {
          status: "ACTIVE",
          blocksSent: { none: { blockedUserId: me } },
          blocksReceived: { none: { blockerId: me } },
        },
      },
      select: { ownerId: true, title: true, city: true, monthlyRent: true },
    });
    if (!home || home.ownerId === me) return null;
    const peer = home.ownerId;
    const match = await this.db.match.findFirst({
      where: {
        OR: [
          { firstUserId: me, secondUserId: peer },
          { firstUserId: peer, secondUserId: me },
        ],
      },
      select: { id: true },
    });
    if (!match) return null;
    return { me, home, matchId: match.id, messageId: "listing-request:" + match.id + ":" + id };
  }
  @Get(":id/request")
  @Header("Cache-Control", "private, no-store")
  async status(@Req() req: Request, @Param("id") id: string) {
    const ctx = await this.context(req, id);
    if (!ctx) return { matchId: null, sent: false };
    const message = await this.db.message.findUnique({
      where: { id: ctx.messageId },
      select: { id: true },
    });
    return { matchId: ctx.matchId, sent: !!message };
  }
  @Post(":id/request")
  async request(@Req() req: Request, @Param("id") id: string) {
    const ctx = await this.context(req, id);
    if (!ctx)
      throw new NotFoundException("Only a current match can request this available listing.");
    const { me, home, matchId, messageId } = ctx;
    await this.limits.consume({
      scope: "messages",
      ip: req.ip ?? "unknown",
      identifier: me,
      ipLimit: 300,
      accountLimit: 60,
      windowMs: 60000,
    });
    // A deterministic ID makes double taps and network retries safe across devices.
    const inserted = await this.db.message.createMany({
      data: [
        {
          id: messageId,
          matchId,
          senderId: me,
          body:
            "I’m interested in “" +
            home.title +
            "” in " +
            home.city +
            " (₹" +
            home.monthlyRent.toLocaleString("en-IN") +
            "/month). Is it still available? Can we arrange a viewing?",
        },
      ],
      skipDuplicates: true,
    });
    if (inserted.count) void this.alerts.send(home.ownerId, "messages").catch(() => undefined);
    return { matchId, sent: true };
  }
}

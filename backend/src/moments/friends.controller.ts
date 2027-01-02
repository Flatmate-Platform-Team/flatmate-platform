import { between, lockPair, checkPair, removeConnection } from "./connections";
import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsService } from "./moments.service";
const PERSON = {
  select: { id: true, displayName: true, profile: { select: { avatarUrl: true, city: true } } },
};

@Controller("friends")
export class FriendsController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly moments: MomentsService,
  ) {}
  @Get() async list(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.db.friendship.findMany({
      where: { status: "ACCEPTED", OR: [{ requesterId: user.id }, { recipientId: user.id }] },
      include: { requester: PERSON, recipient: PERSON },
      orderBy: { acceptedAt: "desc" },
    });
    return {
      friends: rows.map((r) => (r.requesterId === user.id ? r.recipient : r.requester)),
    };
  }
  @Get("requests") async requests(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const [incoming, outgoing] = await Promise.all([
      this.db.friendship.findMany({
        where: { recipientId: user.id, status: "PENDING" },
        include: { requester: PERSON },
      }),
      this.db.friendship.findMany({
        where: { requesterId: user.id, status: "PENDING" },
        include: { recipient: PERSON },
      }),
    ]);
    return {
      incoming: incoming.map((r) => ({ id: r.id, user: r.requester, createdAt: r.createdAt })),
      outgoing: outgoing.map((r) => ({ id: r.id, user: r.recipient, createdAt: r.createdAt })),
    };
  }

  @Get("circle")
  async circle(@Req() req: Request) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const sent = { recipientId: me },
      received = { requesterId: me };
    const first = { secondUserId: me },
      second = { firstUserId: me };
    const [people, homes] = await Promise.all([
      this.db.user.findMany({
        where: {
          status: "ACTIVE",
          id: { not: me },
          blocksSent: { none: { blockedUserId: me } },
          blocksReceived: { none: { blockerId: me } },
          OR: [
            { matchesAsFirst: { some: first } },
            { matchesAsSecond: { some: second } },
            { friendshipsSent: { some: sent } },
            { friendshipsReceived: { some: received } },
          ],
        },
        select: {
          id: true,
          displayName: true,
          profile: { select: { avatarUrl: true } },
          matchesAsFirst: { where: first, select: { id: true } },
          matchesAsSecond: { where: second, select: { id: true } },
          friendshipsSent: { where: sent, select: { status: true } },
          friendshipsReceived: { where: received, select: { status: true } },
          householdMemberships: {
            where: { household: { creatorId: me } },
            select: { householdId: true, status: true },
          },
        },
        orderBy: [{ displayName: "asc" }, { id: "asc" }],
      }),
      this.db.household.findMany({
        where: { creatorId: me },
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return {
      homes,
      people: people.map((p) => {
        const incoming = p.friendshipsSent[0],
          outgoing = p.friendshipsReceived[0];
        return {
          id: p.id,
          displayName: p.displayName,
          avatarUrl: p.profile?.avatarUrl ?? null,
          matched: !!(p.matchesAsFirst.length || p.matchesAsSecond.length),
          state:
            incoming?.status === "ACCEPTED" || outgoing?.status === "ACCEPTED"
              ? "FRIENDS"
              : incoming
                ? "INCOMING"
                : outgoing
                  ? "SENT"
                  : "NONE",
          memberships: p.householdMemberships,
        };
      }),
    };
  }

  @Post(":userId/request") async request(@Req() req: Request, @Param("userId") targetId: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    if (!targetId || me === targetId) throw new BadRequestException("Choose another user.");
    const result = await this.db.$transaction(async (tx) => {
      await checkPair(tx, me, targetId);
      const existing = await tx.friendship.findFirst({ where: between(me, targetId) });
      if (existing) {
        if (existing.status === "ACCEPTED" || existing.requesterId === me)
          return { status: existing.status, notify: false };
        await tx.friendship.update({
          where: { id: existing.id },
          data: { status: "ACCEPTED", acceptedAt: new Date() },
        });
        return { status: "ACCEPTED", notify: true };
      }
      await tx.friendship.create({ data: { requesterId: me, recipientId: targetId } });
      return { status: "PENDING", notify: true };
    });
    if (result.notify) {
      const accepted = result.status === "ACCEPTED";
      await this.moments.notify(
        targetId,
        me,
        null,
        accepted ? "FRIEND_ACCEPTED" : "FRIEND_REQUEST",
        accepted ? "accepted your friend request" : "sent you a friend request",
      );
    }
    return { status: result.status };
  }
  @Post(":userId/accept") async accept(@Req() req: Request, @Param("userId") requesterId: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    await this.db.$transaction(async (tx) => {
      await checkPair(tx, me, requesterId);
      const result = await tx.friendship.updateMany({
        where: { requesterId, recipientId: me, status: "PENDING" },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
      });
      if (!result.count) throw new NotFoundException("This friend request is unavailable.");
    });
    await this.moments.notify(
      requesterId,
      me,
      null,
      "FRIEND_ACCEPTED",
      "accepted your friend request",
    );
    return { status: "ACCEPTED" };
  }
  @Delete(":userId/request") async dismiss(@Req() req: Request, @Param("userId") other: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const result = await this.db.friendship.deleteMany({
      where: { ...between(me, other), status: "PENDING" },
    });
    if (!result.count) throw new NotFoundException("This friend request is no longer pending.");
    return { removed: true };
  }
  @Delete(":userId") async remove(@Req() req: Request, @Param("userId") other: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    await this.db.$transaction(async (tx) => {
      await lockPair(tx, me, other);
      await removeConnection(tx, me, other);
    });
    return { removed: true };
  }
}

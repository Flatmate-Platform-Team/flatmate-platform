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
  private readonly db: any;
  constructor(
    private readonly auth: AuthService,
    prisma: PrismaService,
    private readonly moments: MomentsService,
  ) {
    this.db = prisma as any;
  }
  @Get() async list(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.db.friendship.findMany({
      where: { status: "ACCEPTED", OR: [{ requesterId: user.id }, { recipientId: user.id }] },
      include: { requester: PERSON, recipient: PERSON },
      orderBy: { acceptedAt: "desc" },
    });
    return {
      friends: rows.map((r: any) => (r.requesterId === user.id ? r.recipient : r.requester)),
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
      incoming: incoming.map((r: any) => ({ id: r.id, user: r.requester, createdAt: r.createdAt })),
      outgoing: outgoing.map((r: any) => ({ id: r.id, user: r.recipient, createdAt: r.createdAt })),
    };
  }
  @Post(":userId/request") async request(@Req() req: Request, @Param("userId") targetId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (!targetId || targetId === user.id) throw new BadRequestException("Choose another user.");
    const target = await this.db.user.findFirst({
      where: { id: targetId, status: "ACTIVE" },
      select: { id: true },
    });
    if (
      !target ||
      (await this.db.block.findFirst({
        where: {
          OR: [
            { blockerId: user.id, blockedUserId: targetId },
            { blockerId: targetId, blockedUserId: user.id },
          ],
        },
      }))
    )
      throw new NotFoundException("This user is unavailable.");
    const reverse = await this.db.friendship.findUnique({
      where: { requesterId_recipientId: { requesterId: targetId, recipientId: user.id } },
    });
    if (reverse?.status === "ACCEPTED") return { status: "ACCEPTED" };
    if (reverse?.status === "PENDING") {
      await this.db.friendship.update({
        where: { id: reverse.id },
        data: { status: "ACCEPTED", acceptedAt: new Date() },
      });
      await this.moments.notify(
        targetId,
        user.id,
        null,
        "FRIEND_ACCEPTED",
        "accepted your friend request",
      );
      return { status: "ACCEPTED" };
    }
    const edge = await this.db.friendship.upsert({
      where: { requesterId_recipientId: { requesterId: user.id, recipientId: targetId } },
      update: {},
      create: { requesterId: user.id, recipientId: targetId },
    });
    if (edge.status === "PENDING")
      await this.moments.notify(
        targetId,
        user.id,
        null,
        "FRIEND_REQUEST",
        "sent you a friend request",
      );
    return { status: edge.status };
  }
  @Post(":userId/accept") async accept(@Req() req: Request, @Param("userId") requesterId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const updated = await this.db.friendship.updateMany({
      where: { requesterId, recipientId: user.id, status: "PENDING" },
      data: { status: "ACCEPTED", acceptedAt: new Date() },
    });
    if (!updated.count) throw new NotFoundException("This friend request is unavailable.");
    await this.moments.notify(
      requesterId,
      user.id,
      null,
      "FRIEND_ACCEPTED",
      "accepted your friend request",
    );
    return { status: "ACCEPTED" };
  }
  @Delete(":userId") async remove(@Req() req: Request, @Param("userId") friendId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    await this.db.friendship.deleteMany({
      where: {
        OR: [
          { requesterId: user.id, recipientId: friendId },
          { requesterId: friendId, recipientId: user.id },
        ],
      },
    });
    return { removed: true };
  }
}

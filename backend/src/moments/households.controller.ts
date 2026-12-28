import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Body,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsService } from "./moments.service";
const PERSON = {
  select: { id: true, displayName: true, profile: { select: { avatarUrl: true, city: true } } },
};

@Controller("households")
export class HouseholdsController {
  private readonly db: any;
  constructor(
    private readonly auth: AuthService,
    prisma: PrismaService,
    private readonly moments: MomentsService,
  ) {
    this.db = prisma as any;
  }
  @Get("me") async mine(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.db.householdMember.findMany({
      where: { userId: user.id, status: "ACTIVE" },
      include: {
        household: {
          include: {
            members: {
              where: { status: "ACTIVE" },
              include: { user: PERSON },
              orderBy: { joinedAt: "asc" },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    });
    return {
      households: rows.map((r: any) => ({
        id: r.household.id,
        name: r.household.name,
        creatorId: r.household.creatorId,
        members: r.household.members.map((m: any) => m.user),
      })),
    };
  }
  @Get("invitations") async invitations(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const rows = await this.db.householdMember.findMany({
      where: { userId: user.id, status: "INVITED" },
      include: { household: { include: { creator: PERSON } } },
      orderBy: { invitedAt: "desc" },
    });
    return {
      invitations: rows.map((r: any) => ({
        householdId: r.householdId,
        name: r.household.name,
        invitedBy: r.household.creator,
        invitedAt: r.invitedAt,
      })),
    };
  }
  @Post() async create(@Req() req: Request, @Body() body: any) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80)
      throw new BadRequestException("Household name must be between 2 and 80 characters.");
    const household = await this.db.household.create({
      data: {
        name,
        creatorId: user.id,
        members: {
          create: { userId: user.id, invitedById: user.id, status: "ACTIVE", joinedAt: new Date() },
        },
      },
      select: { id: true, name: true, creatorId: true },
    });
    return { household };
  }
  @Post(":id/invitations") async invite(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: any,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const targetId = typeof body.userId === "string" ? body.userId : "";
    const home = await this.db.household.findFirst({ where: { id, creatorId: user.id } });
    if (!home) throw new NotFoundException("This household is unavailable.");
    const friend = await this.db.friendship.findFirst({
      where: {
        status: "ACCEPTED",
        OR: [
          { requesterId: user.id, recipientId: targetId },
          { requesterId: targetId, recipientId: user.id },
        ],
      },
    });
    if (!friend || !targetId || targetId === user.id)
      throw new NotFoundException("Only an accepted friend can be invited.");
    if (
      await this.db.block.findFirst({
        where: {
          OR: [
            { blockerId: user.id, blockedUserId: targetId },
            { blockerId: targetId, blockedUserId: user.id },
          ],
        },
      })
    )
      throw new NotFoundException("This user is unavailable.");
    const existing = await this.db.householdMember.findUnique({
      where: { householdId_userId: { householdId: id, userId: targetId } },
    });
    if (existing?.status === "INVITED") return { status: "INVITED" };
    if (existing?.status === "ACTIVE") return { status: "ACTIVE" };
    if (existing)
      await this.db.householdMember.update({
        where: { id: existing.id },
        data: { status: "INVITED", invitedById: user.id, invitedAt: new Date(), joinedAt: null },
      });
    else
      await this.db.householdMember.create({
        data: { householdId: id, userId: targetId, invitedById: user.id },
      });
    await this.moments.notify(
      targetId,
      user.id,
      null,
      "HOUSEHOLD_INVITE",
      `invited you to ${home.name}`,
    );
    return { status: "INVITED" };
  }
  @Post(":id/accept") async accept(@Req() req: Request, @Param("id") id: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const result = await this.db.householdMember.updateMany({
      where: { householdId: id, userId: user.id, status: "INVITED" },
      data: { status: "ACTIVE", joinedAt: new Date() },
    });
    if (!result.count) throw new NotFoundException("This household invitation is unavailable.");
    return { status: "ACTIVE" };
  }
  @Delete(":id/members/:userId") async remove(
    @Req() req: Request,
    @Param("id") id: string,
    @Param("userId") userId: string,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (
      !(await this.db.household.findFirst({ where: { id, creatorId: user.id } })) ||
      user.id === userId
    )
      throw new NotFoundException("This household or member is unavailable.");
    await this.db.householdMember.deleteMany({ where: { householdId: id, userId } });
    return { removed: true };
  }
}

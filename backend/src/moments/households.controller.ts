import { between, checkPair } from "./connections";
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
  constructor(
    private readonly auth: AuthService,
    private readonly db: PrismaService,
    private readonly moments: MomentsService,
  ) {}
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
      households: rows.map((r) => ({
        id: r.household.id,
        name: r.household.name,
        creatorId: r.household.creatorId,
        members: r.household.members.map((m) => m.user),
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
      invitations: rows.map((r) => ({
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
    @Body() body: { userId?: string },
  ) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const target = typeof body?.userId === "string" ? body.userId : "";
    const result = await this.db.$transaction(async (tx) => {
      const home = await tx.household.findFirst({ where: { id, creatorId: me } });
      if (!home) throw new NotFoundException("This household is unavailable.");
      await checkPair(tx, me, target);
      if (
        !(await tx.friendship.findFirst({ where: { ...between(me, target), status: "ACCEPTED" } }))
      )
        throw new NotFoundException("Only an accepted friend can be invited.");
      const existing = await tx.householdMember.findUnique({
        where: { householdId_userId: { householdId: id, userId: target } },
      });
      if (existing) return { status: existing.status, notify: "" };
      await tx.householdMember.create({
        data: { householdId: id, userId: target, invitedById: me, status: "INVITED" },
      });
      return { status: "INVITED", notify: home.name };
    });
    if (result.notify)
      await this.moments.notify(
        target,
        me,
        null,
        "HOUSEHOLD_INVITE",
        `invited you to ${result.notify}`,
      );
    return { status: result.status };
  }
  @Post(":id/accept") async accept(@Req() req: Request, @Param("id") id: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    return this.db.$transaction(async (tx) => {
      const invite = await tx.householdMember.findFirst({
        where: { householdId: id, userId: me, status: "INVITED" },
        include: { household: { select: { creatorId: true } } },
      });
      const unavailable = new NotFoundException("This household invitation is unavailable.");
      if (!invite || invite.household.creatorId !== invite.invitedById) throw unavailable;
      await checkPair(tx, me, invite.invitedById);
      if (
        !(await tx.friendship.findFirst({
          where: { ...between(me, invite.invitedById), status: "ACCEPTED" },
        }))
      )
        throw unavailable;
      const result = await tx.householdMember.updateMany({
        where: { id: invite.id, userId: me, status: "INVITED" },
        data: { status: "ACTIVE", joinedAt: new Date() },
      });
      if (!result.count) throw unavailable;
      return { status: "ACTIVE" };
    });
  }
  @Delete(":id/invitations/me") async decline(@Req() req: Request, @Param("id") id: string) {
    const { id: me } = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const result = await this.db.householdMember.deleteMany({
      where: { householdId: id, userId: me, status: "INVITED" },
    });
    if (!result.count)
      throw new NotFoundException("This household invitation is no longer pending.");
    return { declined: true };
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

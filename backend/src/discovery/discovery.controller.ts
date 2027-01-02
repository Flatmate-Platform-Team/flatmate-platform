import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Post,
  Query,
  Req,
  Param,
} from "@nestjs/common";
import type { Request } from "express";
import { Prisma } from "@prisma/client";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { calculateCompatibility } from "./compatibility";
import { listingBrowse } from "../listings/listing-browse";
import { orderedMatchPair } from "./match-pair";

@Controller("flatmates")
export class DiscoveryController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  async discover(@Req() req: Request, @Query("city") cityQuery?: string) {
    const currentUser = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const city = typeof cityQuery === "string" ? cityQuery.trim().slice(0, 80) : "";
    const where = this.discoveryFilter(currentUser.id, city);
    return this.discoveryList(currentUser.id, where);
  }

  private discoveryFilter(userId: string, city = "") {
    // Filter on indexed relations without materializing the member's full history.
    const where: Prisma.UserWhereInput = {
      id: { not: userId },
      status: { not: "SUSPENDED" },
      profile: { isNot: null },
      passesReceived: { none: { fromUserId: userId } },
      blocksReceived: { none: { blockerId: userId } },
      blocksSent: { none: { blockedUserId: userId } },
    };
    if (city) where.profile = { is: { city: { contains: city, mode: "insensitive" } } };

    return where;
  }

  @Get("dashboard")
  async dashboard(@Req() req: Request) {
    const member = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const where = this.discoveryFilter(member.id);
    const homes = listingBrowse({});
    const fields = { city: true, budgetMin: true, budgetMax: true, preferences: true } as const;
    const [profile, flatmates, people, total, listings] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId: member.id },
        select: { ...fields, avatarUrl: true },
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 60,
        select: { id: true, displayName: true, profile: { select: fields } },
      }),
      this.prisma.listing.count({ where: homes.where }),
      this.prisma.listing.findMany({
        where: homes.where,
        orderBy: homes.orderBy,
        take: 8,
        select: {
          id: true,
          city: true,
          title: true,
          neighborhood: true,
          monthlyRent: true,
          bedrooms: true,
          furnished: true,
          photoUrls: true,
          savedBy: { where: { userId: member.id }, select: { listingId: true } },
        },
      }),
    ]);
    const best =
      people
        .map(({ id, displayName, profile: other }) => {
          const { aligned, compared, score } = calculateCompatibility(profile, other);
          return { id, displayName, aligned, compared, score };
        })
        .filter((item) => item.compared >= 3 && item.aligned > 0)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.compared - a.compared)[0] ?? null;
    return {
      name: member.displayName,
      avatarUrl: profile?.avatarUrl,
      city: profile?.city,
      flatmates,
      total,
      best,
      listings: listings.map(({ savedBy, ...listing }) => ({
        ...listing,
        saved: savedBy.length > 0,
      })),
    };
  }

  private async discoveryList(userId: string, where: Prisma.UserWhereInput) {
    const users = await this.prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 60,
      select: {
        id: true,
        displayName: true,
        profile: {
          select: {
            avatarUrl: true,
            bio: true,
            city: true,
            budgetMin: true,
            budgetMax: true,
            preferences: true,
          },
        },
      },
    });
    const sentLikes = await this.prisma.like.findMany({
      where: { fromUserId: userId, toUserId: { in: users.map((user) => user.id) } },
      select: { toUserId: true },
    });
    const likedIds = new Set(sentLikes.map((like) => like.toUserId));
    return { people: users.map((user) => ({ ...user, liked: likedIds.has(user.id) })) };
  }

  @Get(":targetUserId/compatibility")
  async compatibility(@Req() req: Request, @Param("targetUserId") targetUserId: string) {
    const currentUser = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    if (
      targetUserId === currentUser.id ||
      (await this.isBlockedEitherWay(currentUser.id, targetUserId))
    ) {
      throw new NotFoundException("This profile is unavailable.");
    }
    const [you, person] = await Promise.all([
      this.prisma.profile.findUnique({
        where: { userId: currentUser.id },
        select: { city: true, budgetMin: true, budgetMax: true, preferences: true },
      }),
      this.prisma.user.findFirst({
        where: { id: targetUserId, status: { not: "SUSPENDED" }, profile: { isNot: null } },
        select: {
          id: true,
          displayName: true,
          profile: { select: { city: true, budgetMin: true, budgetMax: true, preferences: true } },
        },
      }),
    ]);
    if (!person) throw new NotFoundException("This profile is unavailable.");
    return {
      person: { id: person.id, displayName: person.displayName },
      ...calculateCompatibility(you, person.profile),
    };
  }

  @Post(":targetUserId/like")
  async like(@Req() req: Request, @Param("targetUserId") targetUserId: string) {
    const currentUser = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    if (!targetUserId || targetUserId === currentUser.id)
      throw new BadRequestException("You can’t like your own profile.");
    if (await this.isBlockedEitherWay(currentUser.id, targetUserId))
      throw new BadRequestException("This profile is unavailable.");

    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, status: { not: "SUSPENDED" } },
      select: { id: true },
    });
    if (!target) throw new BadRequestException("This profile is no longer available.");

    await this.prisma.like.upsert({
      where: { fromUserId_toUserId: { fromUserId: currentUser.id, toUserId: target.id } },
      update: {},
      create: { fromUserId: currentUser.id, toUserId: target.id },
    });

    const reciprocal = await this.prisma.like.findUnique({
      where: { fromUserId_toUserId: { fromUserId: target.id, toUserId: currentUser.id } },
      select: { id: true },
    });
    if (!reciprocal) return { matched: false };

    const [firstUserId, secondUserId] = orderedMatchPair(currentUser.id, target.id);
    const match = await this.prisma.match.upsert({
      where: { firstUserId_secondUserId: { firstUserId, secondUserId } },
      update: {},
      create: { firstUserId, secondUserId },
      select: { id: true },
    });
    return { matched: true, matchId: match.id };
  }

  @Post(":targetUserId/pass")
  async pass(@Req() req: Request, @Param("targetUserId") targetUserId: string) {
    const currentUser = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    if (!targetUserId || targetUserId === currentUser.id)
      throw new BadRequestException("You can’t pass your own profile.");
    if (await this.isBlockedEitherWay(currentUser.id, targetUserId))
      throw new BadRequestException("This profile is unavailable.");

    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, status: { not: "SUSPENDED" }, profile: { isNot: null } },
      select: { id: true },
    });
    if (!target) throw new BadRequestException("This profile is no longer available.");

    await this.prisma.pass.upsert({
      where: { fromUserId_toUserId: { fromUserId: currentUser.id, toUserId: target.id } },
      update: {},
      create: { fromUserId: currentUser.id, toUserId: target.id },
    });
    return { passed: true };
  }

  private async isBlockedEitherWay(userId: string, targetUserId: string) {
    return Boolean(
      await this.prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: userId, blockedUserId: targetUserId },
            { blockerId: targetUserId, blockedUserId: userId },
          ],
        },
        select: { id: true },
      }),
    );
  }
}

const visibleHomes = {
  where: { status: "ACTIVE", reviewStatus: { in: ["APPROVED", "LEGACY"] } },
  select: { id: true, title: true, monthlyRent: true, city: true },
  orderBy: { createdAt: "desc" },
} satisfies Prisma.ListingFindManyArgs;
@Controller("matches")
export class MatchesController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  async list(@Req() req: Request) {
    const currentUser = await this.auth.getUserFromRequest(
      req.headers.cookie,
      req.headers.authorization,
    );
    const blocks = await this.prisma.block.findMany({
      where: { OR: [{ blockerId: currentUser.id }, { blockedUserId: currentUser.id }] },
      select: { blockerId: true, blockedUserId: true },
    });
    const blockedIds = blocks.map((block) =>
      block.blockerId === currentUser.id ? block.blockedUserId : block.blockerId,
    );
    const matches = await this.prisma.match.findMany({
      where: {
        firstUser: { status: { not: "SUSPENDED" } },
        secondUser: { status: { not: "SUSPENDED" } },
        OR: [
          { firstUserId: currentUser.id, secondUserId: { notIn: blockedIds } },
          { secondUserId: currentUser.id, firstUserId: { notIn: blockedIds } },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        firstUser: {
          select: {
            id: true,
            listings: visibleHomes,
            displayName: true,
            profile: {
              select: { bio: true, city: true, avatarUrl: true, budgetMin: true, budgetMax: true },
            },
          },
        },
        secondUser: {
          select: {
            id: true,
            listings: visibleHomes,
            displayName: true,
            profile: {
              select: { bio: true, city: true, avatarUrl: true, budgetMin: true, budgetMax: true },
            },
          },
        },
      },
    });
    return {
      you: {
        id: currentUser.id,
        displayName: currentUser.displayName,
        avatarUrl:
          (
            await this.prisma.profile.findUnique({
              where: { userId: currentUser.id },
              select: { avatarUrl: true },
            })
          )?.avatarUrl ?? null,
      },
      matches: matches.map((match) => ({
        id: match.id,
        createdAt: match.createdAt,
        person: match.firstUserId === currentUser.id ? match.secondUser : match.firstUser,
      })),
    };
  }
}

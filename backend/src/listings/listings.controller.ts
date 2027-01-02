import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { Prisma } from "@prisma/client";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { listingInput } from "./listing-input";
import { listingBrowse } from "./listing-browse";

// Only the lister gets the exact edit pin. Public and saved views use a neighbourhood.
function publicArea<T extends { latitude?: number | null; longitude?: number | null }>(row: T) {
  if (row.latitude == null && row.longitude == null) return row;
  return {
    ...row,
    latitude: row.latitude == null ? null : Number(row.latitude.toFixed(2)),
    longitude: row.longitude == null ? null : Number(row.longitude.toFixed(2)),
  };
}
@Controller("listings")
export class ListingsController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  private listingSummary = {
    id: true,
    title: true,
    description: true,
    city: true,
    neighborhood: true,
    latitude: true,
    longitude: true,
    monthlyRent: true,
    deposit: true,
    bedrooms: true,
    furnished: true,
    photoUrls: true,
    amenities: true,
    reviewStatus: true,
    availableFrom: true,
    createdAt: true,
    owner: { select: { displayName: true } },
  } as const;

  @Get()
  async browse(@Query() query: Record<string, string | string[] | undefined>) {
    const { where, orderBy, offset, limit } = listingBrowse(query);
    const listings = await this.prisma.listing.findMany({
      where,
      orderBy,
      skip: offset,
      take: limit + 1,
      select: this.listingSummary,
    });
    return {
      listings: listings.slice(0, limit).map(publicArea),
      nextOffset: listings.length > limit ? offset + limit : null,
    };
  }

  @Get("saved")
  async saved(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const saves = await this.prisma.savedListing.findMany({
      where: {
        userId: user.id,
        listing: {
          status: "ACTIVE",
          owner: { status: { not: "SUSPENDED" } },
          reviewStatus: { in: ["APPROVED", "LEGACY"] },
        },
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true, listing: { select: this.listingSummary } },
    });
    return { listings: saves.map((item) => publicArea(item.listing)) };
  }

  @Get("mine")
  async mine(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const listings = await this.prisma.listing.findMany({
      where: { ownerId: user.id },
      orderBy: { createdAt: "desc" },
      select: { ...this.listingSummary, status: true, reviewNote: true, reviewedAt: true },
    });
    return { listings };
  }

  @Get(":id")
  async detail(@Param("id") id: string) {
    const listing = await this.prisma.listing.findFirst({
      where: {
        id,
        status: "ACTIVE",
        owner: { status: { not: "SUSPENDED" } },
        reviewStatus: { in: ["APPROVED", "LEGACY"] },
      },
      select: this.listingSummary,
    });
    if (!listing) throw new NotFoundException("This listing is no longer available.");
    return { listing: publicArea(listing) };
  }

  @Patch(":id")
  async update(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const existing = await this.prisma.listing.findFirst({
      where: { id, ownerId: user.id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException("Listing not found.");
    if (
      body.status !== undefined &&
      !["ACTIVE", "RENTED", "ARCHIVED"].includes(String(body.status))
    )
      throw new BadRequestException("Choose a valid listing status.");
    const details = body.title === undefined ? {} : listingInput(body);
    if (body.title === undefined && body.status === undefined)
      throw new BadRequestException("Provide listing details or a status.");
    const listing = await this.prisma.listing.update({
      where: { id },
      data: {
        ...details,
        ...(body.title !== undefined
          ? { reviewStatus: "PENDING" as const, reviewNote: null, reviewedAt: null }
          : {}),
        ...(body.status ? { status: body.status as "ACTIVE" | "RENTED" | "ARCHIVED" } : {}),
      },
      select: { ...this.listingSummary, status: true, reviewNote: true, reviewedAt: true },
    });
    return { listing };
  }

  @Post(":id/save")
  async save(@Req() req: Request, @Param("id") listingId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const listing = await this.prisma.listing.findFirst({
      where: {
        id: listingId,
        status: "ACTIVE",
        owner: { status: { not: "SUSPENDED" } },
        reviewStatus: { in: ["APPROVED", "LEGACY"] },
      },
      select: { id: true },
    });
    if (!listing) throw new BadRequestException("This listing is no longer available.");

    const db = this.prisma as any;
    await db.savedListing.upsert({
      where: { userId_listingId: { userId: user.id, listingId } },
      update: {},
      create: { userId: user.id, listingId },
    });
    return { saved: true, listingId };
  }

  @Delete(":id/save")
  async unsave(@Req() req: Request, @Param("id") listingId: string) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const db = this.prisma as any;
    await db.savedListing.deleteMany({ where: { userId: user.id, listingId } });
    return { saved: false, listingId };
  }

  @Post()
  async create(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const owner = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const listing = await this.prisma.listing.create({
      data: { ...listingInput(body), ownerId: owner.id },
      select: this.listingSummary,
    });
    return { listing };
  }
}

import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
} from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsStorageService } from "../moments/moments-storage.service";

@Controller("admin")
export class AdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
    private readonly storage: MomentsStorageService,
  ) {}

  private async requireAdmin(req: Request) {
    const currentUser = await this.auth.getUserFromCookie(req.headers.cookie);
    if (currentUser.role !== "ADMIN") throw new ForbiddenException("Admin access is required.");
  }

  @Get("listing-reviews")
  async listingReviews(@Req() req: Request, @Query("status") status?: string) {
    await this.requireAdmin(req);
    if (status && !["LEGACY", "PENDING", "APPROVED", "REJECTED"].includes(status))
      throw new NotFoundException("Choose a valid review status.");
    const listings = await this.prisma.listing.findMany({
      ...(status
        ? { where: { reviewStatus: status as "LEGACY" | "PENDING" | "APPROVED" | "REJECTED" } }
        : {}),
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { owner: { select: { displayName: true } } },
      omit: { latitude: true, longitude: true },
    });
    return { listings };
  }

  @Patch("listing-reviews/:id")
  async reviewListing(
    @Req() req: Request,
    @Param("id") id: string,
    @Body() body: { status?: unknown; note?: unknown; updatedAt?: unknown },
  ) {
    await this.requireAdmin(req);
    if (body.status !== "APPROVED" && body.status !== "REJECTED")
      throw new NotFoundException("Choose Approve or Reject.");
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > 500 || (body.status === "REJECTED" && !note))
      throw new NotFoundException("Add a reason of up to 500 characters when rejecting.");
    const version = typeof body.updatedAt === "string" ? new Date(body.updatedAt) : new Date("");
    if (Number.isNaN(version.getTime()))
      throw new NotFoundException("Reload the listing before reviewing.");
    const result = await this.prisma.listing.updateMany({
      where: { id, updatedAt: version },
      data: { reviewStatus: body.status, reviewNote: note || null, reviewedAt: new Date() },
    });
    if (!result.count)
      throw new ConflictException("This listing changed. Reload it before reviewing.");
    const updated = await this.prisma.listing.findUnique({
      where: { id },
      select: { id: true, reviewStatus: true, reviewNote: true, reviewedAt: true, updatedAt: true },
    });
    return { listing: updated };
  }

  @Get("profiles")
  async profiles(@Req() req: Request) {
    await this.requireAdmin(req);

    const profiles = await this.prisma.profile.findMany({
      orderBy: { user: { createdAt: "desc" } },
      take: 200,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            displayName: true,
            status: true,
            isTestAccount: true,
            createdAt: true,
          },
        },
      },
    });
    return { profiles };
  }

  @Get("moment-reports")
  async momentReports(@Req() req: Request, @Query("status") status?: string) {
    await this.requireAdmin(req);
    const statuses = ["OPEN", "REVIEWED", "DISMISSED"];
    if (status && !statuses.includes(status))
      throw new NotFoundException("Choose a valid report status.");
    const reports = await this.prisma.momentReport.findMany({
      ...(status ? { where: { status: status as "OPEN" | "REVIEWED" | "DISMISSED" } } : {}),
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: {
        reporter: { select: { id: true, displayName: true } },
        moment: { include: { owner: { select: { id: true, displayName: true } } } },
      },
    });
    return {
      reports: await Promise.all(
        reports.map(async (report) => {
          let mediaUrl: string | null = null;
          try {
            mediaUrl = await this.storage.readUrl(report.moment.mediaKey);
          } catch {
            /* Text details remain available when private storage is not configured. */
          }
          return {
            id: report.id,
            reason: report.reason,
            status: report.status,
            createdAt: report.createdAt,
            reporter: report.reporter,
            moment: {
              id: report.moment.id,
              mediaType: report.moment.mediaType,
              mediaUrl,
              caption: report.moment.caption,
              overlayText: report.moment.overlayText,
              createdAt: report.moment.createdAt,
              expiresAt: report.moment.expiresAt,
              owner: report.moment.owner,
            },
          };
        }),
      ),
    };
  }

  @Patch("moment-reports/:reportId")
  async updateMomentReport(
    @Req() req: Request,
    @Param("reportId") reportId: string,
    @Body() body: { status?: unknown },
  ) {
    await this.requireAdmin(req);
    if (body.status !== "REVIEWED" && body.status !== "DISMISSED" && body.status !== "OPEN") {
      throw new NotFoundException("Choose Open, Reviewed, or Dismissed.");
    }
    const report = await this.prisma.momentReport.findUnique({
      where: { id: reportId },
      select: { id: true },
    });
    if (!report) throw new NotFoundException("This report is no longer available.");
    return this.prisma.momentReport.update({
      where: { id: reportId },
      data: { status: body.status },
    });
  }

  @Get("user-reports")
  async userReports(@Req() req: Request, @Query("status") status?: string) {
    await this.requireAdmin(req);
    const statuses = ["OPEN", "REVIEWED", "DISMISSED"];
    if (status && !statuses.includes(status)) {
      throw new NotFoundException("Choose a valid report status.");
    }
    const db = this.prisma as any;
    const reports = await db.userReport.findMany({
      ...(status ? { where: { status } } : {}),
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        reason: true,
        status: true,
        createdAt: true,
        reporter: { select: { id: true, displayName: true } },
        target: { select: { id: true, displayName: true, status: true } },
      },
    });
    return { reports };
  }

  @Patch("user-reports/:reportId")
  async updateUserReport(
    @Req() req: Request,
    @Param("reportId") reportId: string,
    @Body() body: { status?: unknown },
  ) {
    await this.requireAdmin(req);
    if (body.status !== "REVIEWED" && body.status !== "DISMISSED" && body.status !== "OPEN") {
      throw new NotFoundException("Choose Open, Reviewed, or Dismissed.");
    }
    const db = this.prisma as any;
    const report = await db.userReport.findUnique({
      where: { id: reportId },
      select: { id: true },
    });
    if (!report) throw new NotFoundException("This report is no longer available.");
    return db.userReport.update({ where: { id: reportId }, data: { status: body.status } });
  }

  @Delete("test-accounts/:userId")
  async removeTestAccount(@Req() req: Request, @Param("userId") userId: string) {
    await this.requireAdmin(req);

    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isTestAccount: true },
    });
    if (!target) throw new NotFoundException("This account no longer exists.");
    if (!target.isTestAccount)
      throw new ForbiddenException("Only designated test accounts can be removed here.");

    await this.prisma.user.delete({ where: { id: target.id } });
    return { success: true };
  }
}

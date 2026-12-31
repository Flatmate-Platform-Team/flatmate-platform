import { Body, Controller, Get, Patch, Req, BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { Request } from "express";
import { AuthService } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";

@Controller("profiles/me")
export class ProfilesController {
  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  private readonly preferenceKeys = [
    "cleanliness",
    "sleep",
    "guests",
    "food",
    "noise",
    "personalSpace",
  ] as const;

  @Get()
  async getProfile(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const profile = await this.prisma.profile.findUnique({ where: { userId: user.id } });
    return { user, profile };
  }

  @Get("verification")
  async getVerification(@Req() req: Request) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    const [identities, reviews, proofs] = await Promise.all([
      this.prisma.oAuthIdentity.findMany({
        where: { userId: user.id },
        select: { provider: true },
        orderBy: { provider: "asc" },
      }),
      this.prisma.listing.groupBy({
        by: ["reviewStatus"],
        where: { ownerId: user.id, status: "ACTIVE" },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<
        { emailAt: Date | null; phoneAt: Date | null }[]
      >`SELECT "emailAt","phoneAt" FROM "AccountProof" WHERE "userId"=${user.id}`,
    ]);
    const counts = { APPROVED: 0, PENDING: 0, REJECTED: 0, LEGACY: 0 };
    for (const review of reviews) counts[review.reviewStatus] = review._count._all;
    const verifiedEmail =
      !!proofs[0]?.emailAt ||
      identities.some(
        (identity) => identity.provider === "GOOGLE" || identity.provider === "APPLE",
      );
    return {
      email: {
        status: verifiedEmail ? "VERIFIED" : "NOT_VERIFIED",
        providers: identities
          .filter((identity) => identity.provider === "GOOGLE" || identity.provider === "APPLE")
          .map((identity) => identity.provider),
      },
      phone: { status: proofs[0]?.phoneAt ? "VERIFIED" : "NOT_VERIFIED" },
      identity: { status: "PENDING_PROVIDER" },
      listings: { status: "PENDING_PROVIDER", reviews: counts },
    };
  }

  @Patch()
  async updateProfile(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const user = await this.auth.getUserFromRequest(req.headers.cookie, req.headers.authorization);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new BadRequestException("Provide profile fields as a JSON object.");
    }
    const fields = ["city", "bio", "budgetMin", "budgetMax", "preferences"] as const;
    const hasField = (field: string) => Object.prototype.hasOwnProperty.call(body, field);
    if (!fields.some(hasField)) {
      throw new BadRequestException("Provide at least one profile field to update.");
    }

    const textField = (field: "city" | "bio", label: string, maximum: number) => {
      if (!hasField(field)) return undefined;
      const value = body[field];
      if (value === null || value === "") return null;
      if (typeof value !== "string") throw new BadRequestException(`${label} must be text.`);
      const normalized = value.trim();
      if (normalized.length > maximum)
        throw new BadRequestException(`${label} must be ${maximum} characters or fewer.`);
      return normalized || null;
    };
    const budgetField = (field: "budgetMin" | "budgetMax") => {
      if (!hasField(field)) return undefined;
      const value = body[field];
      if (value === null || value === "") return null;
      if (typeof value !== "number" && typeof value !== "string") {
        throw new BadRequestException("Enter a valid monthly budget.");
      }
      const amount = typeof value === "string" && value.trim() === "" ? null : Number(value);
      if (amount === null) return null;
      if (!Number.isInteger(amount) || amount < 0 || amount > 1000000) {
        throw new BadRequestException("Enter a valid monthly budget.");
      }
      return amount;
    };
    const preferencesField = (): Prisma.InputJsonValue | typeof Prisma.DbNull | undefined => {
      if (!hasField("preferences")) return undefined;
      const value = body.preferences;
      if (value === null) return Prisma.DbNull;
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new BadRequestException("Answer all lifestyle questions before saving.");
      }
      const answers = value as Record<string, unknown>;
      if (
        Object.keys(answers).length !== this.preferenceKeys.length ||
        this.preferenceKeys.some((key) => !Object.prototype.hasOwnProperty.call(answers, key))
      ) {
        throw new BadRequestException("Answer all lifestyle questions before saving.");
      }
      for (const key of this.preferenceKeys) {
        const answer = answers[key];
        if (!Number.isInteger(answer) || (answer as number) < 0 || (answer as number) > 2) {
          throw new BadRequestException("Lifestyle answers must be one of the listed choices.");
        }
      }
      return answers as Prisma.InputJsonValue;
    };

    const city = textField("city", "City", 100);
    const bio = textField("bio", "Bio", 500);
    const budgetMin = budgetField("budgetMin");
    const budgetMax = budgetField("budgetMax");
    const preferences = preferencesField();
    const existing = await this.prisma.profile.findUnique({ where: { userId: user.id } });
    const nextBudgetMin = budgetMin === undefined ? (existing?.budgetMin ?? null) : budgetMin;
    const nextBudgetMax = budgetMax === undefined ? (existing?.budgetMax ?? null) : budgetMax;
    if (nextBudgetMin !== null && nextBudgetMax !== null && nextBudgetMin > nextBudgetMax) {
      throw new BadRequestException("Minimum budget cannot exceed maximum budget.");
    }

    const update: {
      city?: string | null;
      bio?: string | null;
      budgetMin?: number | null;
      budgetMax?: number | null;
      preferences?: Prisma.InputJsonValue | typeof Prisma.DbNull;
    } = {};
    if (city !== undefined) update.city = city;
    if (bio !== undefined) update.bio = bio;
    if (budgetMin !== undefined) update.budgetMin = budgetMin;
    if (budgetMax !== undefined) update.budgetMax = budgetMax;
    if (preferences !== undefined) update.preferences = preferences;

    const updated = await this.prisma.profile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        city: city ?? null,
        bio: bio ?? null,
        budgetMin: budgetMin ?? null,
        budgetMax: budgetMax ?? null,
        ...(preferences === undefined ? {} : { preferences }),
      },
      update,
    });
    return { profile: updated };
  }
}

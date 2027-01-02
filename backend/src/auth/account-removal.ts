import { Injectable } from "@nestjs/common";
import { Interval } from "@nestjs/schedule";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { ListingStorage } from "../listings/listing-storage";
import { PrismaService } from "../prisma/prisma.service";
import { MomentsStorageService } from "../moments/moments-storage.service";

@Injectable()
export class AccountRemoval {
  constructor(
    private readonly db: PrismaService,
    private readonly storage: MomentsStorageService,
    private readonly photos: ListingStorage,
  ) {}

  async erase(tx: Prisma.TransactionClient, id: string) {
    await tx.$executeRaw`INSERT INTO "AccountMediaCleanup" ("key","kind")
 SELECT "avatarUrl",'avatar' FROM "Profile" WHERE "userId"=${id} AND "avatarUrl" LIKE '/profile-photos/%' ON CONFLICT DO NOTHING`;
    // Preserve other active members' household. A sole owner's household cascades.
    const homes = await tx.household.findMany({
      where: { creatorId: id },
      select: {
        id: true,
        members: {
          where: { status: "ACTIVE", userId: { not: id } },
          orderBy: [{ joinedAt: "asc" }, { userId: "asc" }],
          take: 1,
          select: { userId: true },
        },
      },
    });
    for (const home of homes)
      if (home.members.length)
        await tx.household.update({
          where: { id: home.id },
          data: { creatorId: home.members[0].userId },
        });

    // Keep shared ledgers and chore history under a non-login, anonymous reference.
    const historyId = randomUUID();
    const expenses = await tx.householdExpense.count({
      where: { OR: [{ enteredById: id }, { paidById: id }] },
    });
    const chores = await tx.householdChore.count({ where: { createdById: id } });
    if (expenses || chores) {
      await tx.user.create({
        data: {
          id: historyId,
          email: historyId + "@deleted.invalid",
          displayName: "Former member",
          status: "SUSPENDED",
        },
      });
      await tx.householdExpense.updateMany({
        where: { enteredById: id },
        data: { enteredById: historyId },
      });
      await tx.householdExpense.updateMany({
        where: { paidById: id },
        data: { paidById: historyId },
      });
      await tx.householdChore.updateMany({
        where: { createdById: id },
        data: { createdById: historyId },
      });
    }
    await tx.householdRepayment.updateMany({
      where: { fromUserId: id },
      data: { fromUserId: historyId },
    });
    await tx.householdRepayment.updateMany({
      where: { toUserId: id },
      data: { toUserId: historyId },
    });
    await tx.householdMember.updateMany({
      where: { invitedById: id },
      data: { invitedById: historyId },
    });

    await tx.$executeRaw`INSERT INTO "AccountMediaCleanup" ("key","kind")
      SELECT "mediaKey",'moment' FROM "Moment" WHERE "ownerId"=${id} ON CONFLICT DO NOTHING`;
    await tx.$executeRaw`INSERT INTO "AccountMediaCleanup" ("key","kind")
      SELECT DISTINCT photo,'listing' FROM "Listing", unnest("photoUrls") AS photo
      WHERE "ownerId"=${id} AND photo LIKE '/listing-media/%' AND NOT EXISTS
      (SELECT 1 FROM "Listing" other WHERE other."ownerId"<>${id} AND photo=ANY(other."photoUrls"))
      ON CONFLICT DO NOTHING`;
    await tx.user.delete({ where: { id } });
  }

  @Interval(60000)
  async cleanup() {
    const pending = await this.db.$queryRaw<
      { key: string; kind: string }[]
    >`SELECT "key","kind" FROM "AccountMediaCleanup" LIMIT 50`;
    for (const { key, kind } of pending) {
      try {
        if (kind === "avatar" && key.startsWith("/profile-photos/avatar-"))
          await this.photos.remove(key.slice("/profile-photos/".length));
        else if (kind === "moment") await this.storage.remove(key);
        else if (/^\/listing-media\/[a-f0-9-]{36}\.jpg$/i.test(key)) {
          const referenced = await this.db.listing.count({ where: { photoUrls: { has: key } } });
          if (!referenced) await this.photos.remove(key.slice("/listing-media/".length));
        }
        await this.db.$executeRaw`DELETE FROM "AccountMediaCleanup" WHERE "key"=${key}`;
      } catch {
        console.warn("Account media cleanup will retry.");
      }
    }
  }
}

import type { Prisma } from "@prisma/client";
import { NotFoundException } from "@nestjs/common";

// Serialize requests in either direction, including two devices tapping Add at once.
export async function lockPair(tx: Prisma.TransactionClient, me: string, other: string) {
  return tx.$queryRaw<
    { id: string; status: string }[]
  >`SELECT "id","status" FROM "User" WHERE "id" IN (${me},${other}) ORDER BY "id" FOR UPDATE`;
}
export async function checkPair(tx: Prisma.TransactionClient, me: string, other: string) {
  if (!other || me === other) throw new NotFoundException("Choose another member.");
  const active = await lockPair(tx, me, other);
  if (
    active.length !== 2 ||
    active.some((u) => u.status !== "ACTIVE") ||
    (await tx.block.findFirst({
      where: {
        OR: [
          { blockerId: me, blockedUserId: other },
          { blockerId: other, blockedUserId: me },
        ],
      },
    }))
  )
    throw new NotFoundException("This connection is unavailable.");
}
export function between(a: string, b: string) {
  return {
    OR: [
      { requesterId: a, recipientId: b },
      { requesterId: b, recipientId: a },
    ],
  };
}
export async function removeConnection(tx: Prisma.TransactionClient, a: string, b: string) {
  await tx.friendship.deleteMany({ where: between(a, b) });
  await tx.householdMember.deleteMany({
    where: {
      status: "INVITED",
      OR: [
        { userId: a, invitedById: b },
        { userId: b, invitedById: a },
      ],
    },
  });
}

CREATE TABLE "HouseholdRepayment" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),
    CONSTRAINT "HouseholdRepayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HouseholdRepayment_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "HouseholdRepayment_participants_check" CHECK ("fromUserId" <> "toUserId")
);

CREATE INDEX "HouseholdRepayment_householdId_createdAt_idx" ON "HouseholdRepayment"("householdId", "createdAt");

ALTER TABLE "HouseholdRepayment" ADD CONSTRAINT "HouseholdRepayment_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

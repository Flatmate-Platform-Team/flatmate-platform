CREATE TYPE "HouseholdExpenseCategory" AS ENUM ('RENT', 'UTILITIES', 'GROCERIES', 'HOUSEHOLD', 'OTHER');

CREATE TABLE "HouseholdExpense" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "enteredById" TEXT NOT NULL,
    "paidById" TEXT NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "category" "HouseholdExpenseCategory" NOT NULL DEFAULT 'OTHER',
    "amount" INTEGER NOT NULL,
    "incurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HouseholdExpense_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HouseholdChore" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "assignedToId" TEXT,
    "title" VARCHAR(100) NOT NULL,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HouseholdChore_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HouseholdAgreement" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "monthlyRent" INTEGER,
    "moveInDate" TIMESTAMP(3),
    "moveOutDate" TIMESTAMP(3),
    "cleaningPlan" VARCHAR(2000),
    "guestPolicy" VARCHAR(2000),
    "quietHours" VARCHAR(200),
    "sharedExpenseNotes" VARCHAR(2000),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HouseholdAgreement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HouseholdAgreementAcknowledgement" (
    "agreementId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "acknowledgedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HouseholdAgreementAcknowledgement_pkey" PRIMARY KEY ("agreementId", "userId")
);

CREATE INDEX "HouseholdExpense_householdId_incurredAt_idx" ON "HouseholdExpense"("householdId", "incurredAt");
CREATE INDEX "HouseholdExpense_paidById_incurredAt_idx" ON "HouseholdExpense"("paidById", "incurredAt");
CREATE INDEX "HouseholdChore_householdId_dueAt_idx" ON "HouseholdChore"("householdId", "dueAt");
CREATE INDEX "HouseholdChore_assignedToId_completedAt_idx" ON "HouseholdChore"("assignedToId", "completedAt");
CREATE UNIQUE INDEX "HouseholdAgreement_householdId_key" ON "HouseholdAgreement"("householdId");
CREATE INDEX "HouseholdAgreementAcknowledgement_userId_acknowledgedAt_idx" ON "HouseholdAgreementAcknowledgement"("userId", "acknowledgedAt");

ALTER TABLE "HouseholdExpense" ADD CONSTRAINT "HouseholdExpense_householdId_fkey"
    FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdExpense" ADD CONSTRAINT "HouseholdExpense_enteredById_fkey"
    FOREIGN KEY ("enteredById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdExpense" ADD CONSTRAINT "HouseholdExpense_paidById_fkey"
    FOREIGN KEY ("paidById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "HouseholdChore" ADD CONSTRAINT "HouseholdChore_householdId_fkey"
    FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdChore" ADD CONSTRAINT "HouseholdChore_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdChore" ADD CONSTRAINT "HouseholdChore_assignedToId_fkey"
    FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "HouseholdAgreement" ADD CONSTRAINT "HouseholdAgreement_householdId_fkey"
    FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdAgreementAcknowledgement" ADD CONSTRAINT "HouseholdAgreementAcknowledgement_agreementId_fkey"
    FOREIGN KEY ("agreementId") REFERENCES "HouseholdAgreement"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdAgreementAcknowledgement" ADD CONSTRAINT "HouseholdAgreementAcknowledgement_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

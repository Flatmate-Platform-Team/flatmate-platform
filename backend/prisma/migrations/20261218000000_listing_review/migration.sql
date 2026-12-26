CREATE TYPE "ListingReviewStatus" AS ENUM ('LEGACY', 'PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "Listing"
  ADD COLUMN "reviewStatus" "ListingReviewStatus" NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "reviewNote" VARCHAR(500),
  ADD COLUMN "reviewedAt" TIMESTAMP(3);

ALTER TABLE "Listing" ALTER COLUMN "reviewStatus" SET DEFAULT 'PENDING';

CREATE INDEX "Listing_reviewStatus_createdAt_idx" ON "Listing"("reviewStatus", "createdAt");

CREATE TABLE "MemberModeration" (
  "id" SERIAL PRIMARY KEY,
  "targetId" TEXT NOT NULL REFERENCES "User"("id") ON UPDATE CASCADE ON DELETE CASCADE,
  "actorId" TEXT REFERENCES "User"("id") ON UPDATE CASCADE ON DELETE SET NULL,
  "previous" "UserStatus" NOT NULL,
  "next" "UserStatus" NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("previous" <> "next")
);
CREATE INDEX "MemberModeration_targetId_id_idx" ON "MemberModeration"("targetId", "id");

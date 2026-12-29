CREATE TABLE "AccountProof" (
  "userId" TEXT PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "emailAt" TIMESTAMP(3),
  "phoneAt" TIMESTAMP(3),
  "phoneHash" TEXT
);
CREATE UNIQUE INDEX "AccountProof_phoneHash_key" ON "AccountProof"("phoneHash");
CREATE TABLE "AccountChallenge" (
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "purpose" TEXT NOT NULL,
  "digest" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("userId","purpose")
);
CREATE INDEX "AccountChallenge_expiresAt_idx" ON "AccountChallenge"("expiresAt");
CREATE TABLE "AuthBucket" (
  "key" TEXT PRIMARY KEY,
  "attempts" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AuthBucket_expiresAt_idx" ON "AuthBucket"("expiresAt");
CREATE TABLE "AccountMediaCleanup" ("key" TEXT PRIMARY KEY, "kind" TEXT NOT NULL);

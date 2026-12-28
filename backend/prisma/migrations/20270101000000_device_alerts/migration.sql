ALTER TABLE "Session" ADD COLUMN "pushAddress" TEXT;
CREATE UNIQUE INDEX "Session_pushAddress_key" ON "Session"("pushAddress");

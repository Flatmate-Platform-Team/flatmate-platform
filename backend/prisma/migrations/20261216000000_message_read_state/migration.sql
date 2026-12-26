ALTER TABLE "Message" ADD COLUMN "readAt" TIMESTAMP(3);

CREATE INDEX "Message_matchId_senderId_readAt_idx" ON "Message"("matchId", "senderId", "readAt");

CREATE INDEX "Listing_status_createdAt_id_idx" ON "Listing" ("status", "createdAt", "id");
CREATE INDEX "Message_matchId_createdAt_id_idx" ON "Message" ("matchId", "createdAt", "id");
DROP INDEX IF EXISTS "Message_matchId_createdAt_idx";

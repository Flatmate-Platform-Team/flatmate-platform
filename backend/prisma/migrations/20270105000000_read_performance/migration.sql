CREATE INDEX "User_createdAt_id_idx" ON "User" ("createdAt","id");
CREATE INDEX "Listing_status_monthlyRent_id_idx" ON "Listing" ("status","monthlyRent","id");
CREATE INDEX "Listing_status_availableFrom_id_idx" ON "Listing" ("status","availableFrom","id");
CREATE INDEX "SavedListing_userId_createdAt_idx" ON "SavedListing" ("userId","createdAt");

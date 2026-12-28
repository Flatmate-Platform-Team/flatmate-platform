ALTER TABLE "Listing" ADD COLUMN "latitude" DOUBLE PRECISION,
ADD COLUMN "longitude" DOUBLE PRECISION,
ADD CONSTRAINT "Listing_area_pin" CHECK (
 ("latitude" IS NULL AND "longitude" IS NULL) OR
 ("latitude" IS NOT NULL AND "longitude" IS NOT NULL AND
 "latitude" BETWEEN -85 AND 85 AND "longitude" BETWEEN -180 AND 180)
);

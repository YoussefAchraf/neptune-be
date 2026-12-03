-- CreateEnum
CREATE TYPE "spot_seabed" AS ENUM ('sand', 'rock', 'reef', 'mixed', 'unknown');

-- CreateEnum
CREATE TYPE "spot_break_type" AS ENUM ('beach', 'reef', 'point', 'rivermouth', 'other');

-- CreateEnum
CREATE TYPE "spot_status" AS ENUM ('pending', 'verified', 'rejected');

-- CreateTable
CREATE TABLE "spots" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "admin_area_code" VARCHAR(10) NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "timezone" TEXT NOT NULL,
    "seabed" "spot_seabed" NOT NULL,
    "break_type" "spot_break_type" NOT NULL,
    "status" "spot_status" NOT NULL DEFAULT 'pending',
    "submitted_by" UUID,
    "verified_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "spots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "spots_status_lat_lng_idx" ON "spots"("status", "lat", "lng");

-- CreateIndex
CREATE INDEX "spots_submitted_by_idx" ON "spots"("submitted_by");

-- CreateIndex
CREATE INDEX "spots_verified_by_idx" ON "spots"("verified_by");

-- CreateIndex
CREATE UNIQUE INDEX "spots_country_code_city_name_key" ON "spots"("country_code", "city", "name");

-- AddForeignKey
ALTER TABLE "spots" ADD CONSTRAINT "spots_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spots" ADD CONSTRAINT "spots_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

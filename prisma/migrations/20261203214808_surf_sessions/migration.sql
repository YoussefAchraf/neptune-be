-- CreateEnum
CREATE TYPE "SessionProduct" AS ENUM ('sunscreen', 'perfume_deodorant', 'moisturizer', 'makeup', 'fuel', 'cigarettes', 'fertilizers_pesticides', 'paints', 'other');

-- CreateEnum
CREATE TYPE "SessionPollutionLevel" AS ENUM ('none', 'low', 'moderate', 'high');

-- CreateEnum
CREATE TYPE "SessionPollutionType" AS ENUM ('debris', 'chemical', 'bacteriological');

-- CreateEnum
CREATE TYPE "SessionReviewStatus" AS ENUM ('not_flagged', 'unreviewed', 'validated', 'rejected');

-- CreateTable
CREATE TABLE "surf_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "spot_id" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "swimmers_count" INTEGER,
    "watermen_count" INTEGER,
    "fishing_boats_count" INTEGER,
    "leisure_boats_count" INTEGER,
    "sailing_boats_count" INTEGER,
    "products_used" "SessionProduct"[],
    "products_other" VARCHAR(100),
    "pollution_level" "SessionPollutionLevel" NOT NULL,
    "pollution_types" "SessionPollutionType"[],
    "notes" VARCHAR(500),
    "forecast_at_session" JSONB,
    "review_status" "SessionReviewStatus" NOT NULL,
    "health_reminder_sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "surf_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "surf_sessions_user_id_started_at_id_idx" ON "surf_sessions"("user_id", "started_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "surf_sessions_spot_id_started_at_idx" ON "surf_sessions"("spot_id", "started_at");

-- AddForeignKey
ALTER TABLE "surf_sessions" ADD CONSTRAINT "surf_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "surf_sessions" ADD CONSTRAINT "surf_sessions_spot_id_fkey" FOREIGN KEY ("spot_id") REFERENCES "spots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "surf_sessions_unreviewed_idx" ON "surf_sessions" ("created_at") WHERE "review_status" = 'unreviewed';
CREATE INDEX "surf_sessions_reminder_idx" ON "surf_sessions" ("ended_at") WHERE "health_reminder_sent_at" IS NULL;

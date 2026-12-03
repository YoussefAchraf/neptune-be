-- Neptune auth core (task 002, ADR 0007 + ADR 0008).
-- The users table holds only template demo users (seeded by the hello boilerplate): they are deleted first,
-- so display_name can be added NOT NULL without a backfill. No Neptune account exists yet (ADR 0007 migration plan).
DELETE FROM "users";

-- CreateEnum
CREATE TYPE "platform_role" AS ENUM ('waterman', 'moderator', 'super_admin');

-- CreateEnum
CREATE TYPE "water_sport" AS ENUM ('surf', 'bodyboard', 'kitesurf', 'windsurf', 'sup', 'swim', 'other');

-- AlterTable
ALTER TABLE "users" DROP COLUMN "firstname",
DROP COLUMN "lastname",
DROP COLUMN "role_name",
ADD COLUMN     "deletion_requested_at" TIMESTAMPTZ(3),
ADD COLUMN     "display_name" VARCHAR(50) NOT NULL,
ADD COLUMN     "email_verified_at" TIMESTAMPTZ(3),
ADD COLUMN     "health_consent_at" TIMESTAMPTZ(3),
ADD COLUMN     "health_consent_version" VARCHAR(20),
ADD COLUMN     "home_region" VARCHAR(100),
ADD COLUMN     "platform_role" "platform_role" NOT NULL DEFAULT 'waterman',
ADD COLUMN     "preferred_sport" "water_sport";

-- DropEnum
DROP TYPE "user_role";

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "rotated_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

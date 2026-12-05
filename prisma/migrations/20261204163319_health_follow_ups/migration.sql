-- CreateEnum
CREATE TYPE "health_symptom" AS ENUM ('otitis', 'gastroenteritis', 'skin_irritation', 'none');

-- CreateTable
CREATE TABLE "health_follow_ups" (
    "id" UUID NOT NULL,
    "surf_session_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "symptoms" "health_symptom"[],
    "reported_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "health_follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "health_follow_ups_surf_session_id_key" ON "health_follow_ups"("surf_session_id");

-- CreateIndex
CREATE INDEX "health_follow_ups_user_id_idx" ON "health_follow_ups"("user_id");

-- AddForeignKey
ALTER TABLE "health_follow_ups" ADD CONSTRAINT "health_follow_ups_surf_session_id_fkey" FOREIGN KEY ("surf_session_id") REFERENCES "surf_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "health_follow_ups" ADD CONSTRAINT "health_follow_ups_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

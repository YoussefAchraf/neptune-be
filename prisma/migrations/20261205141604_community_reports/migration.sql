-- CreateTable
CREATE TABLE "community_reports" (
    "id" UUID NOT NULL,
    "spot_id" UUID NOT NULL,
    "types" "SessionPollutionType"[],
    "source" VARCHAR(20) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "community_reports_spot_id_created_at_idx" ON "community_reports"("spot_id", "created_at");

-- CreateIndex
CREATE INDEX "community_reports_created_at_idx" ON "community_reports"("created_at");

-- AddForeignKey
ALTER TABLE "community_reports" ADD CONSTRAINT "community_reports_spot_id_fkey" FOREIGN KEY ("spot_id") REFERENCES "spots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

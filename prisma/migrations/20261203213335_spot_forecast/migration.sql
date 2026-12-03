-- CreateTable
CREATE TABLE "spot_forecasts" (
    "spot_id" UUID NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "source" TEXT NOT NULL,
    "hours" JSONB NOT NULL,

    CONSTRAINT "spot_forecasts_pkey" PRIMARY KEY ("spot_id")
);

-- AddForeignKey
ALTER TABLE "spot_forecasts" ADD CONSTRAINT "spot_forecasts_spot_id_fkey" FOREIGN KEY ("spot_id") REFERENCES "spots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

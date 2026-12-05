-- CreateTable
CREATE TABLE "moderator_regions" (
    "user_id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "admin_area_code" VARCHAR(10) NOT NULL,

    CONSTRAINT "moderator_regions_pkey" PRIMARY KEY ("user_id","country_code","admin_area_code")
);

-- CreateIndex
CREATE INDEX "spots_status_created_at_idx" ON "spots"("status", "created_at");

-- AddForeignKey
ALTER TABLE "moderator_regions" ADD CONSTRAINT "moderator_regions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable
CREATE TABLE "export_audits" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "user_id" UUID,
    "format" TEXT NOT NULL,
    "filters" JSONB NOT NULL,
    "row_count" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "export_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "export_audits_user_id_idx" ON "export_audits"("user_id");

-- AddForeignKey
ALTER TABLE "export_audits" ADD CONSTRAINT "export_audits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

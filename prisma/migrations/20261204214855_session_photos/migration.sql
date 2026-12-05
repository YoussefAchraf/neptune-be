-- CreateTable
CREATE TABLE "session_photos" (
    "id" UUID NOT NULL,
    "surf_session_id" UUID NOT NULL,
    "data" BYTEA NOT NULL,
    "mime_type" VARCHAR(20) NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "session_photos_surf_session_id_created_at_idx" ON "session_photos"("surf_session_id", "created_at");

-- AddForeignKey
ALTER TABLE "session_photos" ADD CONSTRAINT "session_photos_surf_session_id_fkey" FOREIGN KEY ("surf_session_id") REFERENCES "surf_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

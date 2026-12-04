-- CreateEnum
CREATE TYPE "organization_plan" AS ENUM ('ngo_free', 'pro', 'enterprise');

-- CreateEnum
CREATE TYPE "subscription_status" AS ENUM ('none', 'trialing', 'active', 'past_due', 'canceled');

-- CreateEnum
CREATE TYPE "org_role" AS ENUM ('analyst', 'admin');

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(50) NOT NULL,
    "plan" "organization_plan" NOT NULL,
    "subscription_status" "subscription_status" NOT NULL DEFAULT 'none',
    "stripe_customer_id" TEXT,
    "stripe_subscription_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_regions" (
    "organization_id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "admin_area_code" VARCHAR(10) NOT NULL,

    CONSTRAINT "organization_regions_pkey" PRIMARY KEY ("organization_id","country_code","admin_area_code")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "org_role" "org_role" NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("organization_id","user_id")
);

-- CreateTable
CREATE TABLE "organization_invites" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "org_role" "org_role" NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "accepted_at" TIMESTAMPTZ(3),
    "invited_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_stripe_customer_id_key" ON "organizations"("stripe_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_stripe_subscription_id_key" ON "organizations"("stripe_subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_members_user_id_key" ON "organization_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "organization_invites_token_hash_key" ON "organization_invites"("token_hash");

-- CreateIndex
CREATE INDEX "organization_invites_organization_id_idx" ON "organization_invites"("organization_id");

-- CreateIndex
CREATE INDEX "organization_invites_invited_by_idx" ON "organization_invites"("invited_by");

-- AddForeignKey
ALTER TABLE "organization_regions" ADD CONSTRAINT "organization_regions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- One pending invite per (organization, email); accepted invites stay as history.
CREATE UNIQUE INDEX "organization_invites_pending_email_key" ON "organization_invites"("organization_id", "email") WHERE "accepted_at" IS NULL;

-- Row level security (defense in depth, ROADMAP 010). A row is visible only when the transaction set
-- app.organization_id to its organization (tenant paths), or app.bypass_rls = 'on' (super admin and system
-- paths: slug resolution, whoami membership, invite acceptance). FORCE applies the policies to the table owner
-- too; superusers and BYPASSRLS roles are never subject to RLS (PostgreSQL rule). NULLIF: a transaction-local
-- setting reads back as '' once the transaction ends.
ALTER TABLE "organization_regions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_regions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "organization_regions"
  USING (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

ALTER TABLE "organization_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_members" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "organization_members"
  USING (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

ALTER TABLE "organization_invites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_invites" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "organization_invites"
  USING (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

-- export_audits: platform-level rows (organization_id NULL, task 008 super admin exports) stay writable and
-- readable without a tenant setting; organization rows (task 011) only inside their tenant.
ALTER TABLE "export_audits" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "export_audits" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "export_audits"
  USING (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" IS NULL OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (current_setting('app.bypass_rls', true) = 'on' OR "organization_id" IS NULL OR "organization_id" = NULLIF(current_setting('app.organization_id', true), '')::uuid);

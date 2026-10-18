-- AlterEnum
ALTER TYPE "ResourceStatus" ADD VALUE 'RETIRED';

-- Add timestamps to existing clinics. updated_at is nullable during the
-- backfill so existing rows can be migrated without losing data.
ALTER TABLE "clinics"
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "clinics"
SET "updated_at" = CURRENT_TIMESTAMP
WHERE "updated_at" IS NULL;

ALTER TABLE "clinics"
ALTER COLUMN "updated_at" SET NOT NULL;

-- Add timestamps to existing resources using the same safe backfill.
ALTER TABLE "resources"
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "resources"
SET "updated_at" = CURRENT_TIMESTAMP
WHERE "updated_at" IS NULL;

ALTER TABLE "resources"
ALTER COLUMN "updated_at" SET NOT NULL;

-- Add slot hold metadata and safely backfill timestamps for existing slots.
ALTER TABLE "slots"
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "held_by_user_id" TEXT,
ADD COLUMN "hold_expires_at" TIMESTAMP(3),
ADD COLUMN "hold_token" TEXT,
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "slots"
SET "updated_at" = CURRENT_TIMESTAMP
WHERE "updated_at" IS NULL;

ALTER TABLE "slots"
ALTER COLUMN "updated_at" SET NOT NULL;

-- CreateTable
CREATE TABLE "schedules" (
    "id" TEXT NOT NULL,
    "resource_id" TEXT NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "schedules_resource_id_day_of_week_idx" ON "schedules"("resource_id", "day_of_week");

-- CreateIndex
CREATE INDEX "clinic_members_clinic_id_idx" ON "clinic_members"("clinic_id");

-- CreateIndex
CREATE INDEX "clinic_members_user_id_idx" ON "clinic_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_members_clinic_id_user_id_key" ON "clinic_members"("clinic_id", "user_id");

-- CreateIndex
CREATE INDEX "resources_clinic_id_idx" ON "resources"("clinic_id");

-- CreateIndex
CREATE INDEX "resources_clinic_id_type_status_idx" ON "resources"("clinic_id", "type", "status");

-- CreateIndex
CREATE INDEX "resources_name_idx" ON "resources"("name");

-- CreateIndex
CREATE UNIQUE INDEX "slots_hold_token_key" ON "slots"("hold_token");

-- CreateIndex
CREATE INDEX "slots_resource_id_start_at_idx" ON "slots"("resource_id", "start_at");

-- CreateIndex
CREATE INDEX "slots_resource_id_status_start_at_idx" ON "slots"("resource_id", "status", "start_at");

-- CreateIndex
CREATE UNIQUE INDEX "slots_resource_id_start_at_end_at_key" ON "slots"("resource_id", "start_at", "end_at");

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

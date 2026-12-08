-- Extend main's existing migration history with Dev2 availability models.
-- Preserve existing records; invalid legacy data requires explicit correction.
BEGIN;

-- Keep preflight checks and conversion consistent with concurrent writes.
LOCK TABLE "users", "clinics", "clinic_members", "resources", "slots"
IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM "resources"
        WHERE upper(btrim("type")) NOT IN ('DOCTOR', 'MACHINE')
           OR upper(btrim("status")) NOT IN
              ('ONLINE', 'OFFLINE', 'PAUSED', 'BROKEN', 'MAINTENANCE', 'RETIRED')
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: unsupported resource type or status; correct values before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "clinic_members"
        WHERE upper(btrim("staff_role")) NOT IN ('DOCTOR', 'RECEPTIONIST', 'ADMIN')
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: unsupported clinic staff role; correct values before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "slots"
        WHERE upper(btrim("status")) NOT IN ('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED')
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: unsupported slot status; correct values before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "slots" WHERE upper(btrim("status")) = 'HELD'
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: legacy HELD slots have no owner/token/expiry; reconcile holds before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "clinic_members"
        GROUP BY "clinic_id", "user_id" HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: duplicate clinic memberships; reconcile duplicates before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "clinic_members" AS member
        LEFT JOIN "users" AS account ON account."id" = member."user_id"
        WHERE account."id" IS NULL
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: clinic membership references a missing user; reconcile memberships before retrying';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "slots"
        GROUP BY "resource_id", "start_at", "end_at" HAVING count(*) > 1
    ) THEN
        RAISE EXCEPTION 'Dev2 migration: duplicate slot intervals; reconcile duplicates and bookings before retrying';
    END IF;
END $$;

-- CreateEnum
CREATE TYPE "ResourceType" AS ENUM ('DOCTOR', 'MACHINE');

-- CreateEnum
CREATE TYPE "ResourceStatus" AS ENUM ('ONLINE', 'OFFLINE', 'PAUSED', 'BROKEN', 'MAINTENANCE', 'RETIRED');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('AVAILABLE', 'HELD', 'BOOKED', 'BLOCKED');

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('DOCTOR', 'RECEPTIONIST', 'ADMIN');

-- Add timestamps as nullable first, then backfill existing records.
ALTER TABLE "clinics"
ADD COLUMN "address" TEXT,
ADD COLUMN "contact_email" TEXT,
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "default_language" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN "phone" TEXT,
ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Africa/Casablanca',
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "clinics" SET "updated_at" = "created_at";
ALTER TABLE "clinics" ALTER COLUMN "updated_at" SET NOT NULL;

-- Convert existing text values in place; normalize case and outer whitespace.
ALTER TABLE "clinic_members"
ALTER COLUMN "staff_role" TYPE "StaffRole"
USING upper(btrim("staff_role"))::"StaffRole";

ALTER TABLE "resources"
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "resources" SET "updated_at" = "created_at";
ALTER TABLE "resources"
ALTER COLUMN "updated_at" SET NOT NULL,
ALTER COLUMN "status" DROP DEFAULT,
ALTER COLUMN "type" TYPE "ResourceType" USING upper(btrim("type"))::"ResourceType",
ALTER COLUMN "status" TYPE "ResourceStatus" USING upper(btrim("status"))::"ResourceStatus",
ALTER COLUMN "status" SET DEFAULT 'ONLINE'::"ResourceStatus";

ALTER TABLE "slots"
ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "held_by_user_id" TEXT,
ADD COLUMN "hold_expires_at" TIMESTAMP(3),
ADD COLUMN "hold_token" TEXT,
ADD COLUMN "updated_at" TIMESTAMP(3);

UPDATE "slots" SET "updated_at" = "created_at";
ALTER TABLE "slots"
ALTER COLUMN "updated_at" SET NOT NULL,
ALTER COLUMN "status" DROP DEFAULT,
ALTER COLUMN "status" TYPE "SlotStatus" USING upper(btrim("status"))::"SlotStatus",
ALTER COLUMN "status" SET DEFAULT 'AVAILABLE'::"SlotStatus";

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
ALTER TABLE "clinic_members" ADD CONSTRAINT "clinic_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;

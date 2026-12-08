CREATE TYPE "ConsultationState" AS ENUM ('DRAFT', 'FINALIZING', 'FINALIZED');

ALTER TABLE "consultations"
  ADD COLUMN "clinical_reason" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "clinical_history" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "clinical_examination" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "clinical_assessment" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "clinical_plan" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "next_steps" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "shared_reason" TEXT,
  ADD COLUMN "state" "ConsultationState" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "finalized_at" TIMESTAMP(3);

-- Existing completed summaries were already patient-facing. Preserve access;
-- never reinterpret their public note/instructions as private clinical notes.
UPDATE "consultations" AS c
SET "state" = 'FINALIZED', "version" = 1, "finalized_at" = c."updated_at"
FROM "bookings" AS b
WHERE c."booking_id" = b."id" AND b."status" = 'DONE';

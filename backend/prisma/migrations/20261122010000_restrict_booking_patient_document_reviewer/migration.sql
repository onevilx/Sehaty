-- Preserve every booking, document and historical identifier. NOT VALID still
-- enforces new writes and prevents concurrent deletion of referenced users.
-- Legacy orphan references require explicit repair with the identity owner.
-- Never delete clinical rows or silently clear reviewed_by to make this pass.
BEGIN;

CREATE INDEX "bookings_patient_id_idx" ON "bookings"("patient_id");
CREATE INDEX "documents_reviewed_by_idx" ON "documents"("reviewed_by");

ALTER TABLE "bookings"
ADD CONSTRAINT "bookings_patient_id_fkey"
FOREIGN KEY ("patient_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

ALTER TABLE "documents"
ADD CONSTRAINT "documents_reviewed_by_fkey"
FOREIGN KEY ("reviewed_by") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "bookings" AS booking
    WHERE NOT EXISTS (SELECT 1 FROM "users" WHERE "users"."id" = booking."patient_id")
  ) THEN
    ALTER TABLE "bookings" VALIDATE CONSTRAINT "bookings_patient_id_fkey";
  ELSE
    RAISE WARNING 'Historical booking patient references preserved. Coordinate repair with Dev1, then VALIDATE CONSTRAINT bookings_patient_id_fkey.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM "documents" AS document
    WHERE document."reviewed_by" IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM "users" WHERE "users"."id" = document."reviewed_by")
  ) THEN
    ALTER TABLE "documents" VALIDATE CONSTRAINT "documents_reviewed_by_fkey";
  ELSE
    RAISE WARNING 'Historical document reviewer references preserved. Coordinate repair with Dev1, then VALIDATE CONSTRAINT documents_reviewed_by_fkey.';
  END IF;
END $$;

COMMIT;

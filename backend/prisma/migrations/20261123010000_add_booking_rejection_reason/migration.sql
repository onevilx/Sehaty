-- Preserve the patient's original reason and all existing bookings.
-- Historical rejection explanations were not stored and cannot be backfilled.
ALTER TABLE "bookings" ADD COLUMN "rejection_reason" TEXT;

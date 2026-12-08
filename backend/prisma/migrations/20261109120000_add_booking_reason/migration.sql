-- Optional appointment reason; existing bookings remain valid with NULL.
ALTER TABLE "bookings" ADD COLUMN "reason" TEXT;

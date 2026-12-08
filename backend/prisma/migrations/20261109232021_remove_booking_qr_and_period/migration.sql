-- Remove obsolete Booking fields requested by the project. Other Booking data is preserved.
-- AlterTable
ALTER TABLE "bookings" DROP COLUMN "period",
DROP COLUMN "qr_token";

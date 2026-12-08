-- Store tentative holds separately from the final Booking.slotId relation.
-- This migration intentionally does not alter period/qr_token or existing data.
CREATE TABLE "booking_holds" (
    "booking_id" TEXT NOT NULL,
    "slot_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "booking_holds_pkey" PRIMARY KEY ("booking_id")
);

CREATE UNIQUE INDEX "booking_holds_slot_id_key" ON "booking_holds"("slot_id");
CREATE UNIQUE INDEX "booking_holds_token_hash_key" ON "booking_holds"("token_hash");
ALTER TABLE "booking_holds" ADD CONSTRAINT "booking_holds_booking_id_fkey"
    FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "booking_holds" ADD CONSTRAINT "booking_holds_slot_id_fkey"
    FOREIGN KEY ("slot_id") REFERENCES "slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

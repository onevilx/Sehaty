import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

// All draft metadata mutations and Submit acquire this same row lock first.
export async function lockPatientBooking(
  tx: Prisma.TransactionClient,
  bookingId: string,
  patientId: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM bookings
    WHERE id = ${bookingId} AND patient_id = ${patientId}
    FOR UPDATE
  `;
  if (!rows.length) throw new NotFoundException('Booking not found');
}

// Staff and Queue transitions use the same Booking-first lock order.
export async function lockBooking(
  tx: Prisma.TransactionClient,
  bookingId: string,
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
  if (!rows.length) throw new NotFoundException('Booking not found');
}

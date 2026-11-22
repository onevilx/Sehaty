import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AppGateway } from './app.gateway';
import { BOOKING_UPDATED_EVENT } from '../booking/booking-events';

/** Committed domain events invalidate authorized REST views; never send clinical content. */
@Injectable()
export class BookingUpdatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AppGateway,
  ) {}

  // Status transitions arrive once through BookingRealtimeService after commit.
  // These events below change other visible data without a booking transition.
  @OnEvent('booking.status.changed')
  @OnEvent('patient.called')
  @OnEvent('consultation.report.ready')
  async changed(event: { booking_id: string; previous_status?: string }) {
    if (!event || typeof event.booking_id !== 'string') return;
    const booking = await this.prisma.booking.findUnique({
      where: { id: event.booking_id },
      select: {
        id: true,
        patientId: true,
        resourceId: true,
        status: true,
      },
    });
    if (!booking || booking.status === 'DRAFT') return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { clinicId: true, type: true, userId: true },
    });
    if (!resource) return;
    const scopes: Prisma.UserWhereInput[] = [
      {
        userRoles: { some: { role: { name: 'admin' } } },
        clinicMemberships: {
          some: { clinicId: resource.clinicId, staffRole: 'ADMIN' },
        },
      },
      {
        userRoles: { some: { role: { name: 'receptionist' } } },
        clinicMemberships: {
          some: { clinicId: resource.clinicId, staffRole: 'RECEPTIONIST' },
        },
      },
    ];
    if (
      resource.type === 'DOCTOR' &&
      resource.userId &&
      (['APPROVED', 'IN_QUEUE', 'IN_PROGRESS', 'DONE'].includes(
        booking.status,
      ) ||
        (booking.status === 'CANCELLED' &&
          event.previous_status === 'APPROVED'))
    ) {
      scopes.push({
        id: resource.userId,
        userRoles: { some: { role: { name: 'doctor' } } },
        clinicMemberships: {
          some: { clinicId: resource.clinicId, staffRole: 'DOCTOR' },
        },
      });
    }
    // Resolve CURRENT grants from the database, not stale JWT roles or resource rooms.
    const staff = await this.prisma.user.findMany({
      where: { OR: scopes },
      select: { id: true },
    });
    const recipients = new Set([
      booking.patientId,
      ...staff.map(({ id }) => id),
    ]);
    for (const userId of recipients) {
      await this.gateway.emitToUser(userId, BOOKING_UPDATED_EVENT, {
        bookingId: booking.id,
        resourceId: booking.resourceId,
        status: booking.status,
      });
    }
  }
}

import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BookingActor } from './booking-actor';

@Injectable()
export class BookingAccessService {
  // Scope flags are shared with Queue. Callers must enforce the appropriate flag.
  async getResourceScope(
    tx: Prisma.TransactionClient,
    resourceId: string,
    actor: BookingActor,
  ) {
    const resource = await tx.resource.findUnique({
      where: { id: resourceId },
    });
    if (!resource) throw new NotFoundException('Resource not found');
    const member = await tx.clinicMember.findUnique({
      where: {
        clinicId_userId: { clinicId: resource.clinicId, userId: actor.userId },
      },
    });
    const reception = Boolean(
      member &&
      ((member.staffRole === 'ADMIN' && actor.roles.includes('admin')) ||
        (member.staffRole === 'RECEPTIONIST' &&
          actor.roles.includes('receptionist'))),
    );
    const doctor = Boolean(
      member?.staffRole === 'DOCTOR' &&
      actor.roles.includes('doctor') &&
      resource.type === 'DOCTOR' &&
      resource.userId === actor.userId,
    );
    return { resource, reception, doctor };
  }

  async getForStaff(
    tx: Prisma.TransactionClient,
    bookingId: string,
    actor: BookingActor,
  ) {
    const booking = await tx.booking.findUnique({ where: { id: bookingId } });
    if (!booking || !booking.slotId || booking.status === 'DRAFT')
      throw new NotFoundException('Booking not found');
    const scope = await this.getResourceScope(tx, booking.resourceId, actor);
    const doctor =
      scope.doctor &&
      ['APPROVED', 'IN_QUEUE', 'IN_PROGRESS', 'DONE'].includes(booking.status);
    if (!scope.reception && !doctor)
      throw new NotFoundException('Booking not found');
    return { booking, ...scope, doctor };
  }
}

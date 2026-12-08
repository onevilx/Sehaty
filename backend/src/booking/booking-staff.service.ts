import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BookingActor } from './booking-actor';
import { BookingAccessService } from './booking-access.service';
import {
  ListStaffBookingsDto,
  STAFF_BOOKING_STATUSES,
} from './dto/list-staff-bookings.dto';

@Injectable()
export class BookingStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BookingAccessService,
  ) {}

  async getForStaff(bookingId: string, actor: BookingActor) {
    return this.prisma.$transaction(
      async (tx) => {
        const { booking, resource } = await this.access.getForStaff(
          tx,
          bookingId,
          actor,
        );
        const [patient, slot, documents, doctor] = await Promise.all([
          tx.user.findUnique({
            where: { id: booking.patientId },
            select: { id: true, fullName: true, avatarUrl: true },
          }),
          tx.slot.findUnique({
            where: { id: booking.slotId! },
            select: {
              id: true,
              resourceId: true,
              startAt: true,
              endAt: true,
              status: true,
            },
          }),
          tx.document.findMany({
            where: { bookingId, deleting: false },
            select: {
              id: true,
              docType: true,
              fileName: true,
              mimeType: true,
              status: true,
              correctionReason: true,
              reviewVersion: true,
              reviewedBy: true,
              reviewedAt: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'asc' },
          }),
          resource.userId
            ? tx.user.findUnique({
                where: { id: resource.userId },
                select: { avatarUrl: true },
              })
            : null,
        ]);
        return {
          booking: {
            id: booking.id,
            patientId: booking.patientId,
            resourceId: booking.resourceId,
            slotId: booking.slotId,
            type: booking.type,
            reason: booking.reason,
            rejectionReason: booking.rejectionReason,
            status: booking.status,
            createdAt: booking.createdAt,
          },
          patient,
          resource: {
            id: resource.id,
            clinicId: resource.clinicId,
            name: resource.name,
            type: resource.type,
            avatarUrl: doctor?.avatarUrl ?? null,
          },
          slot: slot?.resourceId === booking.resourceId ? slot : null,
          documents,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async list(actorId: string, query: ListStaffBookingsDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const memberships = await tx.clinicMember.findMany({
          where: {
            userId: actorId,
            staffRole: { in: ['RECEPTIONIST', 'ADMIN'] },
          },
          select: { clinicId: true },
        });
        if (!memberships.length)
          throw new ForbiddenException(
            'Reception or admin clinic membership is required',
          );

        const resources = await tx.resource.findMany({
          where: { clinicId: { in: memberships.map((m) => m.clinicId) } },
          select: {
            id: true,
            name: true,
            type: true,
            doctorUser: { select: { avatarUrl: true } },
          },
        });
        const where: Prisma.BookingWhereInput = {
          resourceId: { in: resources.map((r) => r.id) },
          status: { in: query.status ?? [...STAFF_BOOKING_STATUSES] },

          slotId: { not: null },
        };
        const [items, total] = await Promise.all([
          tx.booking.findMany({
            where,
            select: {
              id: true,
              patientId: true,
              resourceId: true,
              slotId: true,
              type: true,
              status: true,
              createdAt: true,
              slot: { select: { startAt: true } },
              documents: {
                where: { deleting: false },
                select: {
                  docType: true,
                  status: true,
                  correctionReason: true,
                },
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            skip: (query.page - 1) * query.pageSize,
            take: query.pageSize,
          }),
          tx.booking.count({ where }),
        ]);

        const patients = await tx.user.findMany({
          where: {
            id: { in: [...new Set(items.map((item) => item.patientId))] },
          },
          select: { id: true, fullName: true, avatarUrl: true },
        });
        const patientById = new Map(
          patients.map((patient) => [patient.id, patient]),
        );
        const resourceById = new Map(
          resources.map((resource) => [resource.id, resource]),
        );
        return {
          items: items.map(({ slot, documents, ...item }) => ({
            ...item,
            patientName: patientById.get(item.patientId)?.fullName ?? null,
            patientAvatarUrl:
              patientById.get(item.patientId)?.avatarUrl ?? null,
            resourceName: resourceById.get(item.resourceId)?.name ?? null,
            resourceType: resourceById.get(item.resourceId)?.type ?? null,
            resourceAvatarUrl:
              resourceById.get(item.resourceId)?.doctorUser?.avatarUrl ?? null,
            slotStartAt: slot?.startAt ?? null,
            documents,
          })),
          total,
          page: query.page,
          pageSize: query.pageSize,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
}

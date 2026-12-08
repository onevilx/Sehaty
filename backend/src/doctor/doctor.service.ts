import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { Prisma, type Clinic } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ResourcesService } from '../resources/resources.service';
import { QueueService } from '../reception/queue.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { lockBooking } from '../booking/booking-lock';
import type {
  SaveConsultationDto,
  ConsultationHistoryQuery,
} from './consultation.dto';

const patientFields = { id: true, fullName: true, avatarUrl: true } as const;

const doctorBookingStates = ['APPROVED', 'IN_QUEUE', 'IN_PROGRESS', 'DONE'];
const documentFields = {
  id: true,
  fileName: true,
  status: true,
  docType: true,
} as const;
const visitSlotFields = {
  startAt: true,
  endAt: true,
  resource: {
    select: {
      id: true,
      name: true,
      doctorUser: { select: { avatarUrl: true } },
      clinic: { select: { id: true, name: true, timezone: true } },
    },
  },
} as const;
type VisitSlot = Prisma.SlotGetPayload<{ select: typeof visitSlotFields }>;
function localDateTime(instant: Date, timezone: string) {

  return DateTime.fromJSDate(instant, { zone: timezone }).toFormat(
    "yyyy-MM-dd'T'HH:mm:ss",
  );
}
function visitContext(slot: VisitSlot | null) {
  return {
    scheduledAt: slot?.startAt ?? null,
    scheduledLocal: slot
      ? localDateTime(slot.startAt, slot.resource.clinic.timezone)
      : null,
    scheduledEndLocal: slot?.endAt
      ? localDateTime(slot.endAt, slot.resource.clinic.timezone)
      : null,
    clinic: slot?.resource.clinic ?? null,
  };
}

@Injectable()
export class DoctorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resources: ResourcesService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  private async scope(userId: string) {
    return this.resources.findDoctorResourceByUserId(userId);
  }

  private bookingScope(
    resourceId: string,
    userId: string,
  ): Prisma.BookingWhereInput {
    return {
      OR: [
        {
          resourceId,
          slotId: { not: null },
          status: { in: doctorBookingStates },
        },
        { consultation: { doctorUserId: userId } },
      ],
    };
  }

  private calendarDate(date: string | undefined, timezone: string) {
    const selected = date ?? DateTime.now().setZone(timezone).toISODate()!;
    if (typeof selected !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(selected))
      throw new BadRequestException('Invalid date');
    const day = DateTime.fromISO(selected, { zone: timezone }).startOf('day');
    if (!day.isValid || day.toISODate() !== selected)
      throw new BadRequestException('Invalid date');
    return day;
  }

  async day(userId: string, date?: string) {
    const resource = await this.scope(userId);
    const clinic = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: resource.clinicId },
    });
    return this.loadDay(
      resource,
      clinic,
      this.calendarDate(date, clinic.timezone),
    );
  }

  async week(userId: string, date?: string) {
    const resource = await this.scope(userId);
    const clinic = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: resource.clinicId },
    });
    const start = this.calendarDate(date, clinic.timezone).startOf('week');
    const days = await Promise.all(
      Array.from({ length: 7 }, (_, index) =>
        this.loadDay(resource, clinic, start.plus({ days: index })),
      ),
    );
    return {
      resource,
      clinic: { id: clinic.id, name: clinic.name },
      timezone: clinic.timezone,
      startDate: start.toISODate(),
      days,
    };
  }

  private async loadDay(
    resource: Awaited<
      ReturnType<ResourcesService['findDoctorResourceByUserId']>
    >,
    clinic: Clinic,
    day: DateTime,
  ) {
    const selected = day.toISODate()!;
    const range = { gte: day.toJSDate(), lt: day.plus({ days: 1 }).toJSDate() };
    const [schedule, slots, bookings, queue] = await Promise.all([
      this.prisma.schedule.findMany({
        where: { resourceId: resource.id, dayOfWeek: day.weekday },
        orderBy: { startTime: 'asc' },
      }),
      this.prisma.slot.findMany({
        where: { resourceId: resource.id, startAt: range },
        orderBy: { startAt: 'asc' },
        select: { id: true, startAt: true, endAt: true, status: true },
      }),
      this.prisma.booking.findMany({
        where: {
          resourceId: resource.id,
          status: { in: doctorBookingStates },
          slotId: { not: null },
          slot: { startAt: range },
        },
        select: {
          id: true,
          patientId: true,
          slotId: true,
          status: true,
          type: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.queueEntry.findMany({
        where: {
          resourceId: resource.id,
          status: { in: ['WAITING', 'CALLED', 'IN_PROGRESS'] },
        },
        orderBy: { position: 'asc' },
      }),
    ]);

    const existing = new Set(bookings.map((booking) => booking.id));
    if (day.hasSame(DateTime.now().setZone(clinic.timezone), 'day')) {
      bookings.push(
        ...(await this.prisma.booking.findMany({
          where: {
            id: {
              in: queue
                .filter((entry) => !existing.has(entry.bookingId))
                .map((entry) => entry.bookingId),
            },
            resourceId: resource.id,
            status: { in: doctorBookingStates },
            slotId: { not: null },
          },
          select: {
            id: true,
            patientId: true,
            slotId: true,
            status: true,
            type: true,
            createdAt: true,
          },
        })),
      );
    }
    const patients = await this.prisma.user.findMany({
      where: { id: { in: bookings.map((booking) => booking.patientId) } },
      select: patientFields,
    });
    return {
      resource,
      clinic: { id: clinic.id, name: clinic.name },
      timezone: clinic.timezone,
      date: selected,
      schedule,
      slots: slots.map((slot) => ({
        ...slot,
        startLocal: localDateTime(slot.startAt, clinic.timezone),
        endLocal: localDateTime(slot.endAt, clinic.timezone),
      })),
      bookings: bookings.map((booking) => ({
        ...booking,
        patient:
          patients.find((patient) => patient.id === booking.patientId) ?? null,
      })),
      queue,
    };
  }

  async consultation(userId: string, bookingId: string) {
    const resource = await this.scope(userId);
    const booking = await this.prisma.booking.findFirst({
      where: {
        id: bookingId,
        ...this.bookingScope(resource.id, userId),
      },
      include: {
        slot: { select: visitSlotFields },
        documents: { select: documentFields },
        consultation: true,
        queueEntries: { select: { id: true, status: true, enqueuedAt: true } },
      },
    });
    if (!booking) throw new NotFoundException('Visit not found');
    const patient = await this.prisma.user.findUnique({
      where: { id: booking.patientId },
      select: patientFields,
    });
    const doctor = await this.prisma.user.findUnique({
      where: { id: booking.consultation?.doctorUserId || userId },
      select: patientFields,
    });
    const measurement = await this.prisma.analyticsVisit.findUnique({
      where: { bookingId },
      select: { completedAt: true },
    });
    return {
      ...visitContext(booking.slot),
      timeline: {
        startedAt: null,
        completedAt: measurement?.completedAt ?? null,
      },
      booking: {
        id: booking.id,
        status: booking.status,
        type: booking.type,
        reason: booking.reason,
        createdAt: booking.createdAt,
      },
      patient,
      doctor,
      resource: booking.slot?.resource
        ? {
            id: booking.slot.resource.id,
            name: booking.slot.resource.name,
            avatarUrl: booking.slot.resource.doctorUser?.avatarUrl ?? null,
          }
        : resource,
      documents: booking.documents,
      queueEntry: booking.queueEntries[0] ?? null,
      consultation:
        booking.consultation?.doctorUserId === userId
          ? booking.consultation
          : null,
      report:
        booking.consultation?.state === 'FINALIZED' && booking.status === 'DONE'
          ? {
              id: booking.consultation.id,
              finalizedAt: booking.consultation.finalizedAt,
              version: booking.consultation.version,
            }
          : null,
      canFinalize:
        booking.consultation?.doctorUserId === userId &&
        booking.consultation.state === 'FINALIZING' &&
        booking.resourceId === resource.id,
      canEdit:
        booking.resourceId === resource.id &&
        booking.status === 'IN_PROGRESS' &&
        booking.queueEntries.some((entry) => entry.status === 'IN_PROGRESS') &&
        (!booking.consultation || booking.consultation.state === 'DRAFT') &&
        (!booking.consultation || booking.consultation.doctorUserId === userId),
    };
  }

  async save(userId: string, bookingId: string, dto: SaveConsultationDto) {
    const resource = await this.scope(userId);
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const currentResource = await tx.resource.findFirst({
            where: {
              id: resource.id,
              userId,
              type: 'DOCTOR',
              clinicId: resource.clinicId,
              clinic: { members: { some: { userId, staffRole: 'DOCTOR' } } },
            },
          });
          const booking = await tx.booking.findFirst({
            where: { id: bookingId, resourceId: resource.id },
            include: {
              consultation: true,
              queueEntries: { select: { status: true } },
            },
          });
          if (!booking || !currentResource)
            throw new NotFoundException('Visit not found');
          if (booking.status !== 'IN_PROGRESS')
            throw new ConflictException(
              'Only an active consultation can be edited',
            );
          if (
            !booking.queueEntries.some(
              (entry) => entry.status === 'IN_PROGRESS',
            )
          )
            throw new ConflictException('The visit has no active queue entry');
          if (
            booking.consultation &&
            booking.consultation.doctorUserId !== userId
          )
            throw new NotFoundException('Visit not found');
          if (booking.consultation && booking.consultation.state !== 'DRAFT')
            throw new ConflictException(
              'Finalizing and finalized reports are read-only',
            );
          if (
            dto.version !== undefined &&
            dto.version !== (booking.consultation?.version ?? 0)
          )
            throw new ConflictException(
              'The consultation changed. Reload before saving',
            );
          const { version: _version, ...fields } = dto;
          return tx.consultation.upsert({
            where: { bookingId },
            create: {
              bookingId,
              doctorUserId: userId,
              ...fields,
              version: 1,
            },
            update: { ...fields, version: { increment: 1 } },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        ['P2034', 'P2002'].includes(error.code)
      ) {
        throw new ConflictException(
          'Visit changed. Reload before saving again',
        );
      }
      throw error;
    }
  }

  async history(userId: string, query: ConsultationHistoryQuery = {}) {
    const resource = await this.scope(userId);
    const clinic = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: resource.clinicId },
    });
    const filters: Prisma.BookingWhereInput[] = [
      this.bookingScope(resource.id, userId),
    ];
    if (query.scope !== 'all') filters.push({ status: 'DONE' });
    if (query.q?.trim()) {
      const q = query.q.trim();
      const patients = await this.prisma.user.findMany({
        where: { fullName: { contains: q, mode: 'insensitive' } },
        select: { id: true },
      });
      filters.push({
        OR: [
          { id: { contains: q, mode: 'insensitive' } },
          { patientId: { in: patients.map((patient) => patient.id) } },
        ],
      });
    }
    if (query.month) {
      const from = DateTime.fromISO(`${query.month}-01`, {
        zone: clinic.timezone,
      });
      if (!from.isValid) throw new BadRequestException('Invalid month');
      filters.push({
        slot: {
          startAt: {
            gte: from.toJSDate(),
            lt: from.plus({ months: 1 }).toJSDate(),
          },
        },
      });
    }
    const published = {
      status: 'DONE',
      consultation: { is: { state: 'FINALIZED' as const } },
    };
    if (query.report === 'finalized') filters.push(published);
    if (query.report === 'missing') filters.push({ NOT: published });
    const page = query.page ?? 0;
    const order = query.order ?? 'desc';
    const rows = await this.prisma.booking.findMany({
      where: { AND: filters },
      select: {
        id: true,
        patientId: true,
        type: true,
        status: true,
        slot: { select: visitSlotFields },
        consultation: {
          select: {
            id: true,
            state: true,
            finalizedAt: true,
            doctorUserId: true,
          },
        },
      },
      orderBy: [{ slot: { startAt: order } }, { id: order }],
      take: 51,
      skip: page * 50,
    });
    const patients = await this.prisma.user.findMany({
      where: { id: { in: rows.map((row) => row.patientId) } },
      select: patientFields,
    });
    const doctor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: patientFields,
    });
    return {
      resource,
      clinic: { id: clinic.id, name: clinic.name, timezone: clinic.timezone },
      doctor,
      page,
      hasMore: rows.length > 50,
      items: rows.slice(0, 50).map((row) => ({
        id: row.id,
        type: row.type,
        status: row.status,
        ...visitContext(row.slot),
        resource: row.slot?.resource
          ? {
              id: row.slot.resource.id,
              name: row.slot.resource.name,
              avatarUrl: row.slot.resource.doctorUser?.avatarUrl ?? null,
            }
          : resource,
        patient:
          patients.find((patient) => patient.id === row.patientId) ?? null,
        report:
          row.status === 'DONE' && row.consultation?.state === 'FINALIZED'
            ? {
                id: row.consultation.id,
                finalizedAt: row.consultation.finalizedAt,
              }
            : null,
      })),
    };
  }

  private async publishedReport(bookingId: string, patientId?: string) {
    const report = await this.prisma.consultation.findFirst({
      where: {
        bookingId,
        state: 'FINALIZED',
        booking: { status: 'DONE', ...(patientId ? { patientId } : {}) },
      },
      select: {
        id: true,
        bookingId: true,
        note: true,
        instructions: true,
        nextSteps: true,
        sharedReason: true,
        finalizedAt: true,
        updatedAt: true,
        version: true,
        doctor: { select: { fullName: true, avatarUrl: true } },
        booking: {
          select: { patientId: true, slot: { select: visitSlotFields } },
        },
      },
    });
    if (!report)
      throw new NotFoundException('Finalized visit summary not found');
    const { booking, ...fields } = report;
    const patient = await this.prisma.user.findUnique({
      where: { id: booking.patientId },
      select: patientFields,
    });
    return { ...fields, patient, ...visitContext(booking.slot) };
  }

  async report(userId: string, bookingId: string) {
    await this.consultation(userId, bookingId);
    return this.publishedReport(bookingId);
  }

  async finalize(userId: string, bookingId: string, version: number) {
    const resource = await this.scope(userId);
    if (!this.queueService)
      throw new ServiceUnavailableException(
        'Queue completion service unavailable',
      );

    const prepared = await this.prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const currentResource = await tx.resource.findFirst({
        where: {
          id: resource.id,
          userId,
          type: 'DOCTOR',
          clinic: { members: { some: { userId, staffRole: 'DOCTOR' } } },
        },
      });
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, resourceId: resource.id },
        include: {
          consultation: true,
          queueEntries: {
            select: { id: true, status: true, enqueuedAt: true },
          },
        },
      });
      if (
        !booking ||
        !currentResource ||
        !booking.consultation ||
        booking.consultation.doctorUserId !== userId
      )
        throw new NotFoundException('Visit not found');
      const draft = booking.consultation;
      if (draft.state === 'FINALIZED' && booking.status === 'DONE')
        return { done: true, entryId: null };
      if (draft.version !== version)
        throw new ConflictException(
          'The consultation changed. Reload before finalizing',
        );
      if (!draft.note.trim())
        throw new BadRequestException('A patient summary is required');
      const entry = booking.queueEntries.find(
        (item) => item.status === 'IN_PROGRESS' || item.status === 'DONE',
      );
      if (
        !entry ||
        (draft.state === 'DRAFT' &&
          (booking.status !== 'IN_PROGRESS' ||
            entry.status !== 'IN_PROGRESS')) ||
        (draft.state === 'FINALIZING' &&
          !['IN_PROGRESS', 'DONE'].includes(booking.status))
      )
        throw new ConflictException(
          'Visit cannot be completed in its current state',
        );
      if (draft.state === 'DRAFT')
        await tx.consultation.update({
          where: { id: draft.id },
          data: { state: 'FINALIZING' },
        });
      return { done: booking.status === 'DONE', entryId: entry.id };
    });
    if (!prepared.done && prepared.entryId) {
      try {
        await this.queueService.completeQueueEntry(
          { userId, roles: ['doctor'] },
          prepared.entryId,
        );
      } catch (error) {

        const current = await this.prisma.booking.findUnique({
          where: { id: bookingId },
          select: { status: true },
        });
        if (current?.status !== 'DONE') throw error;
      }
    }
    const published = await this.prisma.$transaction(async (tx) => {
      await lockBooking(tx, bookingId);
      const currentResource = await tx.resource.findFirst({
        where: {
          id: resource.id,
          userId,
          type: 'DOCTOR',
          clinic: { members: { some: { userId, staffRole: 'DOCTOR' } } },
        },
      });
      const booking = await tx.booking.findFirst({
        where: { id: bookingId, resourceId: resource.id, status: 'DONE' },
        select: { patientId: true },
      });
      if (!currentResource || !booking)
        throw new ConflictException(
          'The completed visit is no longer authorized',
        );
      const updated = await tx.consultation.updateMany({
        where: {
          bookingId,
          doctorUserId: userId,
          state: 'FINALIZING',
          version,
        },
        data: {
          state: 'FINALIZED',
          finalizedAt: new Date(),
          version: { increment: 1 },
        },
      });
      return { changed: updated.count > 0, patientId: booking.patientId };
    });
    if (published.changed) {
      try {
        await this.events?.emitAsync('consultation.report.ready', {
          user_id: published.patientId,
          booking_id: bookingId,
        });
      } catch {

      }
    }
    return this.report(userId, bookingId);
  }

  async patients(userId: string, q = '') {
    const resource = await this.scope(userId);
    if (typeof q !== 'string' || q.length > 100)
      throw new BadRequestException('Invalid patient search');
    const bookings = await this.prisma.booking.findMany({
      where: {
        ...this.bookingScope(resource.id, userId),
      },
      select: {
        patientId: true,
        status: true,
        slot: { select: visitSlotFields },
      },
      orderBy: { slot: { startAt: 'desc' } },
    });
    const patients = await this.prisma.user.findMany({
      where: {
        id: { in: bookings.map((booking) => booking.patientId) },
        fullName: { contains: q.trim(), mode: 'insensitive' },
      },
      select: patientFields,
      orderBy: { fullName: 'asc' },
      take: 100,
    });
    return patients.map((patient) => {
      const latest = bookings.find(
        (booking) =>
          booking.patientId === patient.id &&
          booking.status === 'DONE' &&
          booking.slot,
      );
      return {
        ...patient,
        lastVisit: latest?.slot?.startAt ?? null,
        lastVisitLocal: latest?.slot
          ? localDateTime(
              latest.slot.startAt,
              latest.slot.resource.clinic.timezone,
            )
          : null,
        timezone: latest?.slot?.resource.clinic.timezone ?? null,
      };
    });
  }

  async patient(userId: string, patientId: string) {
    const resource = await this.scope(userId);
    const visits = await this.prisma.booking.findMany({
      where: {
        patientId,
        ...this.bookingScope(resource.id, userId),
      },
      include: {
        slot: { select: visitSlotFields },
        documents: { select: documentFields },
        consultation: true,
      },
      orderBy: { slot: { startAt: 'desc' } },
    });
    if (!visits.length) throw new NotFoundException('Patient not found');
    const patient = await this.prisma.user.findUnique({
      where: { id: patientId },
      select: patientFields,
    });
    return {
      patient,
      visits: visits.map((visit) => ({
        ...visitContext(visit.slot),
        id: visit.id,
        type: visit.type,
        status: visit.status,
        createdAt: visit.createdAt,
        documents: visit.documents,
        consultation:
          visit.consultation?.doctorUserId === userId
            ? visit.consultation
            : null,
      })),
    };
  }

  async summaries(patientId: string) {
    const summaries = await this.prisma.consultation.findMany({
      where: { state: 'FINALIZED', booking: { patientId, status: 'DONE' } },
      select: {
        bookingId: true,
        updatedAt: true,
        doctor: { select: { fullName: true, avatarUrl: true } },
        booking: { select: { slot: { select: visitSlotFields } } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return summaries.map(({ booking, ...summary }) => ({
      ...summary,
      ...visitContext(booking.slot),
    }));
  }

  async summary(patientId: string, bookingId: string) {
    return this.publishedReport(bookingId, patientId);
  }
}

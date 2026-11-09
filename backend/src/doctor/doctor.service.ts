import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { Prisma, type Clinic } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ResourcesService } from '../resources/resources.service';

const patientFields = { id: true, fullName: true, avatarUrl: true } as const;
// Match Dev3's doctor staff-read states; drafts and reception reviews stay private.
const doctorBookingStates = ['APPROVED', 'IN_QUEUE', 'IN_PROGRESS', 'DONE'];
const documentFields = {
  id: true,
  fileName: true,
  status: true,
  docType: true,
} as const;
const visitSlotFields = {
  startAt: true,
  resource: {
    select: { clinic: { select: { id: true, name: true, timezone: true } } },
  },
} as const;
type VisitSlot = Prisma.SlotGetPayload<{ select: typeof visitSlotFields }>;
function localDateTime(instant: Date, timezone: string) {
  // Display-only wall time; canonical UTC instants remain in startAt/scheduledAt.
  // Keeps schedule grouping consistent when clients have different timezone data.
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
    clinic: slot?.resource.clinic ?? null,
  };
}

@Injectable()
export class DoctorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resources: ResourcesService,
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
    // Include active visits whose scheduled slot was on an earlier day.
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
        queueEntries: { select: { id: true, status: true } },
      },
    });
    if (!booking) throw new NotFoundException('Visit not found');
    const patient = await this.prisma.user.findUnique({
      where: { id: booking.patientId },
      select: patientFields,
    });
    const doctor = await this.prisma.user.findUnique({
      where: { id: userId },
      select: patientFields,
    });
    return {
      ...visitContext(booking.slot),
      booking: {
        id: booking.id,
        status: booking.status,
        type: booking.type,
        reason: booking.reason,
        createdAt: booking.createdAt,
      },
      patient,
      doctor,
      resource,
      documents: booking.documents,
      queueEntry: booking.queueEntries[0] ?? null,
      consultation:
        booking.consultation?.doctorUserId === userId
          ? booking.consultation
          : null,
      canEdit:
        booking.resourceId === resource.id &&
        booking.status === 'IN_PROGRESS' &&
        (!booking.consultation || booking.consultation.doctorUserId === userId),
    };
  }

  async save(
    userId: string,
    bookingId: string,
    dto: { note: string; instructions: string },
  ) {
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
            include: { consultation: true },
          });
          if (!booking || !currentResource)
            throw new NotFoundException('Visit not found');
          if (booking.status !== 'IN_PROGRESS')
            throw new ConflictException(
              'Only an active consultation can be edited',
            );
          if (
            booking.consultation &&
            booking.consultation.doctorUserId !== userId
          )
            throw new NotFoundException('Visit not found');
          return tx.consultation.upsert({
            where: { bookingId },
            create: {
              bookingId,
              doctorUserId: userId,
              note: dto.note,
              instructions: dto.instructions,
            },
            update: { note: dto.note, instructions: dto.instructions },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException(
          'Visit changed. Reload before saving again',
        );
      }
      throw error;
    }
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
      where: { booking: { patientId, status: 'DONE' } },
      select: {
        bookingId: true,
        updatedAt: true,
        doctor: { select: { fullName: true } },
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
    const summary = await this.prisma.consultation.findFirst({
      where: { bookingId, booking: { patientId, status: 'DONE' } },
      select: {
        bookingId: true,
        note: true,
        instructions: true,
        updatedAt: true,
        doctor: { select: { fullName: true } },
        booking: { select: { slot: { select: visitSlotFields } } },
      },
    });
    if (!summary) throw new NotFoundException('Visit summary not found');
    const { booking, ...fields } = summary;
    return { ...fields, ...visitContext(booking.slot) };
  }
}

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAnalyticsQuery } from './admin-overview.dto';

const resourceFields = {
  id: true,
  name: true,
  type: true,
  status: true,
  doctorUser: { select: { avatarUrl: true } },
} as const;
const bookingFields = {
  id: true,
  resourceId: true,
  status: true,
  slot: { select: { resourceId: true, startAt: true } },
} as const;

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAccess(userId: string) {
    await this.context(userId);
  }

  private async context(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
                rolePermissions: { select: { permission: true } },
              },
            },
          },
        },
        clinicMemberships: { include: { clinic: true } },
      },
    });
    const allowed = user?.userRoles.some(
      ({ role }) =>
        role.name === 'admin' &&
        role.rolePermissions.some(
          ({ permission }) =>
            permission.action === 'read' && permission.resource === 'analytics',
        ),
    );
    const membership = user?.clinicMemberships.find(
      (item) => item.clinicId === 'clinic-main' && item.staffRole === 'ADMIN',
    );
    if (!allowed || !membership)
      throw new ForbiddenException('Clinic analytics access is required');
    const clinic = membership.clinic;
    const today = DateTime.now().setZone(clinic.timezone).startOf('day');
    if (!today.isValid)
      throw new BadRequestException('The clinic timezone is invalid');
    return { clinic, today };
  }

  async operations(userId: string) {
    const { clinic, today } = await this.context(userId);
    const end = today.plus({ days: 1 });
    const range = { gte: today.toJSDate(), lt: end.toJSDate() };
    const resources = await this.prisma.resource.findMany({
      where: { clinicId: clinic.id, status: { not: 'RETIRED' } },
      select: resourceFields,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const resourceIds = resources.map((item) => item.id);

    const [bookingResult, queueResult, slotResult] = await Promise.allSettled([
      this.prisma.booking.findMany({
        where: {
          resourceId: { in: resourceIds },
          status: { not: 'DRAFT' },
          slot: { startAt: range },
        },
        select: bookingFields,
      }),
      this.prisma.queueEntry.findMany({
        where: {
          resourceId: { in: resourceIds },
          status: { in: ['WAITING', 'CALLED', 'IN_PROGRESS'] },
          booking: {
            resourceId: { in: resourceIds },
            status: { notIn: ['DRAFT', 'CANCELLED', 'REJECTED', 'DONE'] },
            slot: { startAt: range },
          },
        },
        select: {
          bookingId: true,
          resourceId: true,
          status: true,
          enqueuedAt: true,
          booking: { select: { resourceId: true } },
        },
      }),
      this.prisma.slot.findMany({
        where: {
          resourceId: { in: resourceIds },
          startAt: range,
          endAt: { lte: end.toJSDate() },
          status: { not: 'BLOCKED' },
        },
        select: { resourceId: true },
      }),
    ]);
    const bookings =
      bookingResult.status === 'fulfilled'
        ? bookingResult.value.filter(
            (item) => item.slot?.resourceId === item.resourceId,
          )
        : null;
    const queue =
      queueResult.status === 'fulfilled'
        ? [
            ...new Map(
              queueResult.value
                .filter((item) => item.booking.resourceId === item.resourceId)
                .map((item) => [item.bookingId, item]),
            ).values(),
          ]
        : null;
    const slots = slotResult.status === 'fulfilled' ? slotResult.value : null;
    const activeBookingIds = new Set(queue?.map((item) => item.bookingId));
    const capturedAt = DateTime.now().toMillis();
    const waits = (queue ?? [])
      .filter((item) => item.status === 'WAITING')
      .map((item) => item.enqueuedAt.getTime())
      .filter((instant) => Number.isFinite(instant) && instant <= capturedAt)
      .map((instant) => (capturedAt - instant) / 60000);
    return {
      clinic: { id: clinic.id, name: clinic.name, timezone: clinic.timezone },
      date: today.toISODate(),
      capturedAt: new Date(capturedAt).toISOString(),
      modules: {
        bookings: bookings !== null,
        queue: queue !== null,
        capacity: slots !== null,
      },
      bookingsToday: bookings?.length ?? null,
      patientsWaiting:
        queue?.filter((item) => item.status === 'WAITING').length ?? null,
      averageWaitMin: waits.length
        ? Math.round(waits.reduce((sum, wait) => sum + wait, 0) / waits.length)
        : null,
      completedVisits:
        bookings?.filter((item) => item.status === 'DONE').length ?? null,
      flow: {
        scheduled:
          bookings && queue
            ? bookings.filter(
                (item) =>
                  item.status === 'APPROVED' && !activeBookingIds.has(item.id),
              ).length
            : null,
        waiting:
          queue?.filter((item) => item.status === 'WAITING').length ?? null,
        called:
          queue?.filter((item) => item.status === 'CALLED').length ?? null,
        inService:
          queue?.filter((item) => item.status === 'IN_PROGRESS').length ?? null,
        completed:
          bookings?.filter((item) => item.status === 'DONE').length ?? null,
      },
      resources: resources.map(({ doctorUser, ...resource }) => {
        const capacity = slots?.filter(
          (item) => item.resourceId === resource.id,
        ).length;
        return {
          ...resource,
          avatarUrl: doctorUser?.avatarUrl ?? null,
          booked:
            bookings?.filter((item) => item.resourceId === resource.id)
              .length ?? null,
          capacity: resource.status === 'ONLINE' && capacity ? capacity : null,
          inService:
            queue?.filter(
              (item) =>
                item.resourceId === resource.id &&
                item.status === 'IN_PROGRESS',
            ).length ?? null,
        };
      }),
    };
  }

  async analytics(userId: string, query: AdminAnalyticsQuery) {
    const { clinic, today } = await this.context(userId);
    const range = query.range ?? '7';
    let start = today.minus({ days: range === '30' ? 29 : 6 });
    let end = today;
    if (range === 'custom') {
      const customStart = DateTime.fromISO(query.from ?? '', {
        zone: clinic.timezone,
      }).startOf('day');
      const customEnd = DateTime.fromISO(query.to ?? '', {
        zone: clinic.timezone,
      }).startOf('day');
      if (
        !customStart.isValid ||
        !customEnd.isValid ||
        customStart.toISODate() !== query.from ||
        customEnd.toISODate() !== query.to ||
        customStart > customEnd
      )
        throw new BadRequestException(
          'Choose valid start and end dates in order',
        );
      start = customStart;
      end = customEnd;
    }
    if (end.diff(start, 'days').days > 365)
      throw new BadRequestException('Choose a range of at most 366 days');
    const resources = await this.prisma.resource.findMany({
      where: { clinicId: clinic.id },
      select: resourceFields,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    if (
      query.resourceId &&
      !resources.some((item) => item.id === query.resourceId)
    )
      throw new NotFoundException('Clinic resource not found');
    const resourceIds = resources
      .filter((item) => !query.resourceId || item.id === query.resourceId)
      .map((item) => item.id);
    const bookings = (
      await this.prisma.booking.findMany({
        where: {
          resourceId: { in: resourceIds },
          status: { not: 'DRAFT' },
          slot: {
            startAt: {
              gte: start.toJSDate(),
              lt: end.plus({ days: 1 }).toJSDate(),
            },
          },
        },
        select: bookingFields,
      })
    ).filter((item) => item.slot?.resourceId === item.resourceId);
    const periodDays = end.diff(start, 'days').days + 1;
    const groupDays = range === '30' ? 7 : 1;
    const series: { from: string; to: string; bookings: number }[] = [];
    for (let offset = 0; offset < periodDays; offset += groupDays) {
      const groupStart = start.plus({ days: offset });
      const groupEnd = DateTime.min(
        groupStart.plus({ days: groupDays - 1 }),
        end,
      );
      series.push({
        from: groupStart.toISODate()!,
        to: groupEnd.toISODate()!,
        bookings: 0,
      });
    }
    for (const booking of bookings) {
      const date = DateTime.fromJSDate(booking.slot!.startAt)
        .setZone(clinic.timezone)
        .startOf('day');
      const groupIndex = Math.floor(date.diff(start, 'days').days / groupDays);
      if (series[groupIndex]) series[groupIndex].bookings++;
    }
    const breakdown = resources
      .filter((item) => resourceIds.includes(item.id))
      .map(({ doctorUser, ...resource }) => {
        const rows = bookings.filter(
          (booking) => booking.resourceId === resource.id,
        );
        return {
          ...resource,
          avatarUrl: doctorUser?.avatarUrl ?? null,
          totalBookings: rows.length,
          completedVisits: rows.filter((booking) => booking.status === 'DONE')
            .length,
          averageWaitMin: null,
        };
      })
      .filter((item) => item.totalBookings > 0 || item.id === query.resourceId)
      .sort(
        (a, b) =>
          b.totalBookings - a.totalBookings || a.name.localeCompare(b.name),
      );
    const outcomes = {
      completed: bookings.filter((item) => item.status === 'DONE').length,
      cancelled: bookings.filter((item) => item.status === 'CANCELLED').length,
      rejected: bookings.filter((item) => item.status === 'REJECTED').length,
      pending: bookings.filter(
        (item) => !['DONE', 'CANCELLED', 'REJECTED'].includes(item.status),
      ).length,
    };
    return {
      clinic: { id: clinic.id, name: clinic.name, timezone: clinic.timezone },
      range,
      from: start.toISODate(),
      to: end.toISODate(),
      resourceId: query.resourceId ?? null,
      resourceOptions: resources.map(({ doctorUser, ...resource }) => ({
        ...resource,
        avatarUrl: doctorUser?.avatarUrl ?? null,
      })),
      totalBookings: bookings.length,
      completedVisits: outcomes.completed,

      averageWaitMin: null,
      waitHistoryAvailable: false,
      series,
      resources: breakdown,
      outcomes,
    };
  }
}

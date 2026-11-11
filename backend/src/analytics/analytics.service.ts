import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { DateTime } from 'luxon';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  // Owner events supply transition times; Dev 5 never updates QueueEntry.
  @OnEvent('patient.called')
  async recordCall(data: { booking_id: string }) {
    const entry = await this.prisma.queueEntry.findUnique({
      where: { bookingId: data.booking_id },
      select: { resourceId: true, enqueuedAt: true },
    });
    if (!entry) return;
    const now = new Date();
    const waitMin = Math.max(
      0,
      (now.getTime() - entry.enqueuedAt.getTime()) / 60000,
    );
    await this.prisma.$executeRaw`
      INSERT INTO analytics_visits (booking_id, resource_id, called_at, wait_min)
      VALUES (${data.booking_id}, ${entry.resourceId}, ${now}, ${waitMin})
      ON CONFLICT (booking_id) DO UPDATE SET
        called_at = COALESCE(analytics_visits.called_at, EXCLUDED.called_at),
        wait_min = COALESCE(analytics_visits.wait_min, EXCLUDED.wait_min)
    `;
  }

  @OnEvent('consultation.completed')
  async recordCompletion(data: { booking_id: string }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { resourceId: true },
    });
    if (!booking) return;
    const now = new Date();
    await this.prisma.$executeRaw`
      INSERT INTO analytics_visits (booking_id, resource_id, completed_at)
      VALUES (${data.booking_id}, ${booking.resourceId}, ${now})
      ON CONFLICT (booking_id) DO UPDATE SET
        completed_at = COALESCE(analytics_visits.completed_at, EXCLUDED.completed_at)
    `;
  }

  async getSummary() {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: 'clinic-main' },
      select: { timezone: true },
    });
    const timezone = clinic?.timezone || 'Africa/Casablanca';
    const day = DateTime.now().setZone(timezone).startOf('day');
    const range = { gte: day.toJSDate(), lt: day.plus({ days: 1 }).toJSDate() };
    const resources = await this.prisma.resource.findMany({
      where: { clinicId: 'clinic-main' },
      select: { id: true, name: true, type: true },
    });
    const resourceIds = resources.map((resource) => resource.id);
    const [bookingsToday, average, completed] = await Promise.all([
      this.prisma.booking.count({
        where: { resourceId: { in: resourceIds }, createdAt: range },
      }),
      this.prisma.analyticsVisit.aggregate({
        where: { resourceId: { in: resourceIds }, calledAt: range },
        _avg: { waitMin: true },
      }),
      this.prisma.analyticsVisit.groupBy({
        by: ['resourceId'],
        where: { resourceId: { in: resourceIds }, completedAt: range },
        _count: { bookingId: true },
      }),
    ]);
    const doctorLoad = resources
      .filter((resource) => resource.type === 'DOCTOR')
      .map((resource) => ({
        resourceId: resource.id,
        name: resource.name,
        patientsSeen:
          completed.find((entry) => entry.resourceId === resource.id)?._count
            .bookingId ?? 0,
      }));
    return {
      date: day.toISODate(),
      timezone,
      bookingsToday,
      averageWaitMin:
        average._avg.waitMin === null ? null : Math.round(average._avg.waitMin),
      patientsSeenToday: completed.reduce(
        (sum, entry) => sum + entry._count.bookingId,
        0,
      ),
      doctorLoad,
      visitMetricsCoverage: 'Recorded from the analytics deployment onwards',
    };
  }

  async getExport() {
    return { summary: await this.getSummary() };
  }
}

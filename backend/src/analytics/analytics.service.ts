import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Get a summary of key metrics for the admin dashboard */
  async getSummary() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Count bookings created today
    const bookingsToday = await this.prisma.booking.count({
      where: { createdAt: { gte: today } },
    });

    // Count total bookings
    const totalBookings = await this.prisma.booking.count();

    // Average queue wait (from queue entries that are DONE)
    const doneEntries = await this.prisma.queueEntry.findMany({
      where: { status: 'DONE' },
      select: { enqueuedAt: true },
    });

    let avgWaitMin = 0;
    if (doneEntries.length > 0) {
      const totalWait = doneEntries.reduce((sum, entry) => {
        const waitMs = Date.now() - entry.enqueuedAt.getTime();
        return sum + waitMs / 60000;
      }, 0);
      avgWaitMin = Math.round(totalWait / doneEntries.length);
    }

    // Doctor load — count bookings per resource today
    const doctorLoad = await this.prisma.booking.groupBy({
      by: ['resourceId'],
      where: { createdAt: { gte: today } },
      _count: { id: true },
    });

    return {
      bookings_today: bookingsToday,
      total_bookings: totalBookings,
      avg_wait_min: avgWaitMin,
      doctor_load: doctorLoad.map((d) => ({
        resource_id: d.resourceId,
        seen_today: d._count.id,
      })),
    };
  }

  /** Export analytics data as JSON */
  async getExport() {
    const summary = await this.getSummary();
    const daily = await this.prisma.analyticsDaily.findMany({
      orderBy: { date: 'desc' },
      take: 30,
    });
    return { summary, daily };
  }
}

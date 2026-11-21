import { Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { AppGateway } from '../gateway/app.gateway';
import { Prisma } from '@prisma/client';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AppGateway,
  ) {}

  async unreadCount(userId: string) {
    return {
      count: await this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    };
  }

  /** Get all notifications for a user (newest first) */
  async findAllForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  /** Mark a notification as read */
  async markAsRead(id: string, userId: string) {
    try {
      return await this.prisma.notification.update({
        where: { id, userId },
        data: { isRead: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Notification not found');
      }

      throw error;
    }
  }
  /** Mark all notifications for a user as read */
  async markAllAsRead(userId: string) {
    return this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
  }

  /** Create a notification and push it live via WebSocket */
  async create(
    userId: string,
    type: string,
    payload: Record<string, unknown> = {},
  ) {
    const notification = await this.prisma.notification.create({
      data: { userId, type, payload: payload as any },
    });

    // Push live to the user's personal room
    this.gateway.emitToUser(userId, 'notification', notification);

    return notification;
  }

  // ============================================================
  // EVENT LISTENERS — other devs emit these, you catch them here
  // ============================================================

  @OnEvent('chat.message.created')
  async onChatMessage(data: { booking_id: string; sender_id: string }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { patientId: true, resourceId: true },
    });
    if (!booking) return;
    if (data.sender_id !== booking.patientId) {
      await this.create(booking.patientId, 'chat.message.created', {
        bookingId: data.booking_id,
      });
      return;
    }
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { clinicId: true },
    });
    if (!resource) return;
    const staff = await this.prisma.user.findMany({
      where: {
        id: { not: data.sender_id },
        OR: [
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
        ],
      },
      select: { id: true },
    });
    await Promise.all(
      staff.map((user) =>
        this.create(user.id, 'chat.message.created', {
          bookingId: data.booking_id,
        }),
      ),
    );
  }

  @OnEvent('booking.submitted')
  async onBookingSubmitted(data: { user_id: string; booking_id: string }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { resourceId: true },
    });
    if (!booking) return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { clinicId: true },
    });
    if (!resource) return;
    const clinicId = resource.clinicId;
    const staff = await this.prisma.user.findMany({
      where: {
        OR: [
          {
            userRoles: { some: { role: { name: 'admin' } } },
            clinicMemberships: { some: { clinicId, staffRole: 'ADMIN' } },
          },
          {
            userRoles: { some: { role: { name: 'receptionist' } } },
            clinicMemberships: {
              some: { clinicId, staffRole: 'RECEPTIONIST' },
            },
          },
        ],
      },
      select: { id: true },
    });
    await Promise.all(
      staff.map((user) =>
        this.create(user.id, 'booking.submitted', {
          bookingId: data.booking_id,
          message: 'A booking has been submitted for review.',
        }),
      ),
    );
  }

  @OnEvent('booking.approved')
  async onBookingApproved(data: { user_id: string; booking_id: string }) {
    await this.create(data.user_id, 'booking.approved', {
      bookingId: data.booking_id,
      message: 'Your booking has been approved!',
    });
  }

  @OnEvent('booking.rejected')
  async onBookingRejected(data: {
    user_id: string;
    booking_id: string;
    reason?: string | null;
  }) {
    await this.create(data.user_id, 'booking.rejected', {
      bookingId: data.booking_id,
      message: 'Your booking has been rejected.',
      reason: data.reason ?? null,
    });
  }

  @OnEvent('queue.moved')
  async onQueueMoved(data: {
    user_id: string;
    booking_id: string;
    position: number;
  }) {
    await this.create(data.user_id, 'queue.moved', {
      bookingId: data.booking_id,
      position: data.position,
      message: `You are now #${data.position} in the queue.`,
    });
  }

  @OnEvent('patient.checked_in')
  async onPatientCheckedIn(data: { user_id: string; booking_id: string }) {
    await this.create(data.user_id, 'patient.checked_in', {
      bookingId: data.booking_id,
      message: 'You have been checked in.',
    });
  }

  @OnEvent('patient.called')
  async onPatientCalled(data: { user_id: string; booking_id: string }) {
    await this.create(data.user_id, 'patient.called', {
      bookingId: data.booking_id,
      message: "It's your turn! Please proceed to the consultation room.",
    });
  }

  @OnEvent('consultation.started')
  async onConsultationStarted(data: { user_id: string; booking_id: string }) {
    await this.create(data.user_id, 'consultation.started', {
      bookingId: data.booking_id,
      message: 'Your consultation has started.',
    });
  }

  @OnEvent('consultation.completed')
  async onConsultationCompleted(data: { user_id: string; booking_id: string }) {
    await this.create(data.user_id, 'consultation.completed', {
      bookingId: data.booking_id,
      message: 'Your consultation has been completed.',
    });
  }

  @OnEvent('consultation.report.ready')
  async onConsultationReportReady(data: {
    user_id: string;
    booking_id: string;
  }) {
    await this.create(data.user_id, 'consultation.report.ready', {
      bookingId: data.booking_id,
      message: 'Your visit summary is ready.',
    });
  }
}

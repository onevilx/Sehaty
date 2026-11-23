import { Injectable, NotFoundException } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { AppGateway } from '../gateway/app.gateway';
import { Prisma } from '@prisma/client';
import type { BookingCancelledEvent } from '../booking/booking-lifecycle.service';
import { createHash } from 'node:crypto';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: AppGateway,
  ) {}

  /** Older rejection rows may contain free text. Never return it through alerts. */
  private safeNotification<
    T extends { type: string; payload: Prisma.JsonValue },
  >(notification: T): T {
    if (notification.type !== 'booking.rejected') return notification;
    const payload = notification.payload;
    const bookingId =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? payload.bookingId
        : undefined;
    return {
      ...notification,
      payload: {
        ...(typeof bookingId === 'string' ? { bookingId } : {}),
        message: 'Your booking has been rejected.',
      },
    };
  }

  async unreadCount(userId: string) {
    return {
      count: await this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    };
  }

  /** Get all notifications for a user (newest first) */
  async findAllForUser(userId: string) {
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return notifications.map((notification) =>
      this.safeNotification(notification),
    );
  }

  /** Mark a notification as read */
  async markAsRead(id: string, userId: string) {
    try {
      const notification = await this.prisma.notification.update({
        where: { id, userId },
        data: { isRead: true },
      });
      return this.safeNotification(notification);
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
    eventKey?: string,
  ) {
    if (type === 'booking.rejected') {
      payload = this.safeNotification({
        type,
        payload: payload as Prisma.JsonObject,
      }).payload as Record<string, unknown>;
    }
    // Lifecycle transitions occur once per booking. Document review cycles have
    // their own version, so a later correction is not mistaken for a replay.
    if (
      !eventKey &&
      typeof payload.bookingId === 'string' &&
      [
        'booking.submitted',
        'booking.approved',
        'booking.rejected',
        'booking.cancelled',
        'patient.checked_in',
        'patient.called',
        'consultation.started',
        'consultation.completed',
        'consultation.report.ready',
      ].includes(type)
    )
      eventKey = payload.bookingId;
    if (
      !eventKey &&
      type.startsWith('document.') &&
      typeof payload.documentId === 'string'
    ) {
      const document = await this.prisma.document.findUnique({
        where: { id: payload.documentId },
        select: { reviewVersion: true },
      });
      if (document)
        eventKey = `${payload.documentId}:${document.reviewVersion}`;
    }
    // Use the existing primary key as the persisted idempotency constraint.
    // Its user/type namespace keeps delivery independent for every recipient.
    const hex = eventKey
      ? createHash('sha256')
          .update(JSON.stringify([userId, type, eventKey]))
          .digest('hex')
      : undefined;
    const id = hex
      ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`
      : undefined;
    let notification;
    try {
      notification = await this.prisma.notification.create({
        data: { ...(id ? { id } : {}), userId, type, payload: payload as any },
      });
    } catch (error) {
      if (
        id &&
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const existing = await this.prisma.notification.findUniqueOrThrow({
          where: { id, userId },
        });
        return this.safeNotification(existing);
      }
      throw error;
    }

    // Push live to the user's personal room
    await this.gateway.emitToUser(userId, 'notification', notification);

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

  @OnEvent('document.replaced')
  async onDocumentReplaced(data: {
    user_id: string;
    booking_id: string;
    document_id: string;
  }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { patientId: true, resourceId: true, status: true },
    });
    if (
      !booking ||
      booking.patientId !== data.user_id ||
      booking.status !== 'IN_REVIEW'
    )
      return;
    const document = await this.prisma.document.findFirst({
      where: {
        id: data.document_id,
        bookingId: data.booking_id,
        status: 'PENDING_REVIEW',
        deleting: false,
      },
      select: { id: true },
    });
    if (!document) return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { clinicId: true },
    });
    if (!resource) return;
    const reviewers = await this.prisma.user.findMany({
      where: {
        id: { not: booking.patientId },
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
      reviewers.map((user) =>
        this.create(user.id, 'document.replaced', {
          bookingId: data.booking_id,
          documentId: data.document_id,
          message: 'A corrected document is ready for review.',
        }),
      ),
    );
  }

  @OnEvent('booking.cancelled')
  async onBookingCancelled(data: BookingCancelledEvent) {
    // Drafts have never entered the staff review/appointment workflow.
    if (!['SUBMITTED', 'IN_REVIEW', 'APPROVED'].includes(data.previous_status))
      return;
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { status: true, patientId: true, resourceId: true },
    });
    if (
      !booking ||
      booking.status !== 'CANCELLED' ||
      booking.patientId !== data.user_id ||
      booking.resourceId !== data.resource_id
    )
      return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { clinicId: true, type: true, userId: true },
    });
    if (!resource) return;

    // Match booking access rules using current roles AND clinic membership.
    const recipients: Prisma.UserWhereInput[] = [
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
      data.previous_status === 'APPROVED' &&
      resource.type === 'DOCTOR' &&
      resource.userId
    ) {
      recipients.push({
        id: resource.userId,
        userRoles: { some: { role: { name: 'doctor' } } },
        clinicMemberships: {
          some: { clinicId: resource.clinicId, staffRole: 'DOCTOR' },
        },
      });
    }
    const staff = await this.prisma.user.findMany({
      where: { id: { not: booking.patientId }, OR: recipients },
      select: { id: true },
    });
    await Promise.all(
      staff.map((user) =>
        this.create(user.id, 'booking.cancelled', {
          bookingId: data.booking_id,
          message: 'A booking has been cancelled.',
        }),
      ),
    );
  }

  @OnEvent('booking.approved')
  async onBookingApproved(data: { user_id: string; booking_id: string }) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: data.booking_id },
      select: { patientId: true, resourceId: true, status: true },
    });
    if (
      !booking ||
      !['APPROVED', 'IN_QUEUE', 'IN_PROGRESS', 'DONE'].includes(booking.status)
    )
      return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: { userId: true, type: true, clinicId: true },
    });
    const doctors =
      resource?.type === 'DOCTOR' && resource.userId
        ? await this.prisma.user.findMany({
            where: {
              id: resource.userId,
              userRoles: { some: { role: { name: 'doctor' } } },
              clinicMemberships: {
                some: { clinicId: resource.clinicId, staffRole: 'DOCTOR' },
              },
            },
            select: { id: true },
          })
        : [];
    await Promise.all(
      [...new Set([booking.patientId, ...doctors.map(({ id }) => id)])].map(
        (id) =>
          this.create(id, 'booking.approved', {
            bookingId: data.booking_id,
            message: 'Your booking has been approved!',
          }),
      ),
    );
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

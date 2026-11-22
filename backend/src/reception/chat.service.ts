import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { lockBooking } from '../booking/booking-lock';

export interface ChatActor {
  userId: string;
  roles: string[];
}

const CHAT_MESSAGE_KINDS = ['text', 'doc_request', 'system'] as const;

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async assertCanAccessBooking(actor: ChatActor, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        patientId: true,
        resourceId: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const isBookingPatient =
      actor.roles.includes('patient') && booking.patientId === actor.userId;

    if (!isBookingPatient) {
      const hasStaffRole = actor.roles.some(
        (role) => role === 'receptionist' || role === 'admin',
      );

      if (!hasStaffRole) {
        throw new ForbiddenException('You cannot access this booking chat');
      }

      const resource = await this.prisma.resource.findUnique({
        where: { id: booking.resourceId },
        select: { clinicId: true },
      });

      const membership = resource
        ? await this.prisma.clinicMember.findUnique({
            where: {
              clinicId_userId: {
                clinicId: resource.clinicId,
                userId: actor.userId,
              },
            },
            select: { staffRole: true },
          })
        : null;

      const hasCurrentAccess = Boolean(
        membership &&
        ((membership.staffRole === 'RECEPTIONIST' &&
          actor.roles.includes('receptionist')) ||
          (membership.staffRole === 'ADMIN' && actor.roles.includes('admin'))),
      );

      if (!hasCurrentAccess) {
        throw new ForbiddenException('You cannot access this booking chat');
      }
    }

    return { id: booking.id, patientId: booking.patientId };
  }

  async sendMessage(actor: ChatActor, dto: SendChatMessageDto) {
    const text = typeof dto.text === 'string' ? dto.text.trim() : '';
    const kind = dto.kind ?? 'text';

    if (!text) {
      throw new BadRequestException('Message text is required');
    }

    if (!CHAT_MESSAGE_KINDS.includes(kind)) {
      throw new BadRequestException('Unsupported message kind');
    }

    const booking = await this.assertCanAccessBooking(actor, dto.bookingId);

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const message = await this.prisma.$transaction(async (tx) => {
      // Serialize first-message creation for this booking. Without this lock,
      // two concurrent senders can both observe no OPEN session and create one.
      await lockBooking(tx, booking.id);

      const session =
        (await tx.chatSession.findFirst({
          where: {
            bookingId: booking.id,
            status: 'OPEN',
          },
          select: {
            id: true,
          },
          orderBy: [{ openedAt: 'asc' }, { id: 'asc' }],
        })) ??
        (await tx.chatSession.create({
          data: {
            bookingId: booking.id,
          },
          select: {
            id: true,
          },
        }));

      return tx.chatMessage.create({
        data: {
          sessionId: session.id,
          senderId: actor.userId,
          text,
          kind,
        },
        select: {
          id: true,
          sessionId: true,
          senderId: true,
          text: true,
          kind: true,
          sentAt: true,
          session: {
            select: {
              bookingId: true,
            },
          },
        },
      });
    });

    // Notify after the transaction commits. Message bodies never enter notification payloads.
    try {
      await this.events?.emitAsync('chat.message.created', {
        booking_id: booking.id,
        sender_id: actor.userId,
      });
    } catch {
      this.logger.error('Chat committed but notification delivery failed');
    }
    return {
      id: message.id,
      bookingId: message.session.bookingId,
      sessionId: message.sessionId,
      senderId: message.senderId,
      text: message.text,
      kind: message.kind,
      sentAt: message.sentAt,
    };
  }

  async getHistory(
    actor: ChatActor,
    bookingId: string,
    lastSeenMessageId?: string,
  ) {
    const booking = await this.assertCanAccessBooking(actor, bookingId);

    const lastSeenMessage = lastSeenMessageId
      ? await this.prisma.chatMessage.findFirst({
          where: {
            id: lastSeenMessageId,
            session: {
              bookingId: booking.id,
              status: 'OPEN',
            },
          },
          select: {
            id: true,
            sentAt: true,
          },
        })
      : null;

    const messages = await this.prisma.chatMessage.findMany({
      where: {
        session: {
          bookingId: booking.id,
          status: 'OPEN',
        },
        ...(lastSeenMessage
          ? {
              OR: [
                { sentAt: { gt: lastSeenMessage.sentAt } },
                {
                  sentAt: lastSeenMessage.sentAt,
                  id: { gt: lastSeenMessage.id },
                },
              ],
            }
          : {}),
      },
      orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        sessionId: true,
        senderId: true,
        text: true,
        kind: true,
        sentAt: true,
      },
    });

    return messages.map((message) => ({
      ...message,
      bookingId,
    }));
  }
}

import {
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface ChatActor {
  userId: string;
  roles: string[];
}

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
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const isReceptionStaff = actor.roles.some(
      (role) => role === 'receptionist' || role === 'admin',
    );

    const isBookingPatient =
      actor.roles.includes('patient') && booking.patientId === actor.userId;

    if (!isReceptionStaff && !isBookingPatient) {
      throw new ForbiddenException('You cannot access this booking chat');
    }

    return booking;
  }

  async sendMessage(actor: ChatActor, dto: SendChatMessageDto) {
    const booking = await this.assertCanAccessBooking(actor, dto.bookingId);

    if (!booking) {
      throw new NotFoundException('Booking not found');
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const session =
        (await tx.chatSession.findFirst({
          where: {
            bookingId: booking.id,
            status: 'OPEN',
          },
          select: {
            id: true,
          },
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
          text: dto.text,
          kind: dto.kind ?? 'text',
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

    const chatSession = await this.prisma.chatSession.findFirst({
      where: {
        bookingId: booking.id,
        status: 'OPEN',
      },
      select: {
        id: true,
      },
    });

    if (!chatSession) {
      return [];
    }

    const lastSeenMessage = lastSeenMessageId
      ? await this.prisma.chatMessage.findFirst({
          where: {
            id: lastSeenMessageId,
            sessionId: chatSession.id,
          },
          select: {
            sentAt: true,
          },
        })
      : null;

    const messages = await this.prisma.chatMessage.findMany({
      where: {
        sessionId: chatSession.id,
        ...(lastSeenMessage
          ? {
              sentAt: {
                gt: lastSeenMessage.sentAt,
              },
            }
          : {}),
      },
      orderBy: {
        sentAt: 'asc',
      },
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

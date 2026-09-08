import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';

export interface ChatSender {
  userId: string;
}

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async sendMessage(sender: ChatSender, dto: SendChatMessageDto) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: dto.bookingId },
      select: {
        id: true,
      },
    });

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
          senderId: sender.userId,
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

  async getHistory(bookingId: string, lastSeenMessageId?: string) {
    const session = await this.prisma.chatSession.findFirst({
      where: {
        bookingId,
        status: 'OPEN',
      },
      select: {
        id: true,
      },
    });

    if (!session) {
      return [];
    }

    const lastSeenMessage = lastSeenMessageId
      ? await this.prisma.chatMessage.findUnique({
          where: { id: lastSeenMessageId },
          select: { sentAt: true },
        })
      : null;

    const messages = await this.prisma.chatMessage.findMany({
      where: {
        sessionId: session.id,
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
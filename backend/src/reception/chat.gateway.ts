import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { Server, Socket } from 'socket.io';
import type { DefaultEventsMap } from 'socket.io';
import { ChatService } from './chat.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';
import { HttpException, ForbiddenException } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { QueueService } from './queue.service';
import { ResourcesService } from '../resources/resources.service';
import { OnEvent } from '@nestjs/event-emitter';
import { CLINIC_MEMBER_ACCESS_CHANGED_EVENT } from '../clinics/clinic-member.events';
import type { ClinicMemberAccessChangedEvent } from '../clinics/clinic-member.events';

interface AuthenticatedSocketData {
  user?: JwtPayload;
}

type AuthenticatedSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  AuthenticatedSocketData
>;

type AuthenticatedServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  AuthenticatedSocketData
>;

interface JoinChatPayload {
  bookingId: string;
  lastSeenMessageId?: string;
}

interface JoinQueuePayload {
  resourceId: string;
}

type SendChatPayload = SendChatMessageDto;

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
export class ChatGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: AuthenticatedServer;

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
    private readonly queueService: QueueService,
    private readonly resourcesService: ResourcesService,
  ) {}

  private throwSocketError(error: unknown): never {
    if (error instanceof HttpException) {
      throw new WsException(error.message);
    }

    throw error;
  }

  private async pruneBookingRoom(bookingId: string): Promise<boolean> {
    const room = `booking:${bookingId}`;

    try {
      const sockets = await this.server.in(room).fetchSockets();

      await Promise.all(
        sockets.map(async (socket) => {
          const user = socket.data.user;

          if (!user) {
            socket.leave(room);
            return;
          }

          try {
            await this.chatService.assertCanAccessBooking(
              { userId: user.sub, roles: user.roles },
              bookingId,
            );
          } catch {
            socket.leave(room);
          }
        }),
      );

      return true;
    } catch (error) {
      this.logger.error(
        `Could not verify chat room access for booking ${bookingId}`,
        error instanceof Error ? error.stack : undefined,
      );
      return false;
    }
  }

  @OnEvent(CLINIC_MEMBER_ACCESS_CHANGED_EVENT)
  async handleClinicMemberAccessChanged(event: ClinicMemberAccessChangedEvent) {
    try {
      const sockets = await this.server
        .in(`user:${event.userId}`)
        .fetchSockets();
      sockets.forEach((socket) => socket.disconnect(true));
    } catch (error) {
      this.logger.error(
        `Could not revoke socket access for user ${event.userId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
  async handleConnection(client: AuthenticatedSocket) {
    const auth = client.handshake.auth as Record<string, unknown>;
    const token = auth.token;

    if (!token || typeof token !== 'string') {
      client.disconnect();
      return;
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

      if (
        typeof payload.sub !== 'string' ||
        !payload.sub ||
        typeof payload.email !== 'string' ||
        !payload.email ||
        !Array.isArray(payload.roles) ||
        !payload.roles.every((role) => typeof role === 'string')
      ) {
        client.disconnect();
        return;
      }

      client.data.user = payload;
      await client.join(`user:${payload.sub}`);
      if (typeof payload.exp === 'number') {
        const timer = setTimeout(
          () => client.disconnect(),
          Math.min(Math.max(0, payload.exp * 1000 - Date.now()), 2147483647),
        );
        timer.unref();
        client.once('disconnect', () => clearTimeout(timer));
      }
    } catch {
      client.disconnect();
    }
  }

  @SubscribeMessage('join-chat')
  async handleJoinChat(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinChatPayload,
  ) {
    try {
      const user = client.data.user;

      if (!user) {
        client.disconnect();
        return;
      }

      const messages = await this.chatService.getHistory(
        { userId: user.sub, roles: user.roles },
        payload.bookingId,
        payload.lastSeenMessageId,
      );

      await client.join(`booking:${payload.bookingId}`);

      client.emit('chat-history', {
        bookingId: payload.bookingId,
        messages,
      });
    } catch (error) {
      console.error('join-chat:', error);
      this.throwSocketError(error);
    }
  }

  @SubscribeMessage('join-queue')
  async handleJoinQueue(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinQueuePayload,
  ) {
    try {
      const user = client.data.user;
      if (!user) {
        client.disconnect();
        return;
      }
      const hasStaffAccess = user.roles.some(
        (role: string) => role === 'admin' || role === 'receptionist',
      );
      if (!hasStaffAccess) {
        if (!user.roles.includes('doctor')) {
          throw new ForbiddenException('you cannot view this queue');
        }
        const resource = await this.resourcesService.findDoctorResourceByUserId(
          user.sub,
        );

        if (resource.id !== payload.resourceId) {
          throw new ForbiddenException('you cannot view this queue');
        }
      }
      const snapshot = await this.queueService.getQueueSnapshot(
        {
          userId: user.sub,
          roles: user.roles,
        },
        payload.resourceId,
      );
      await client.join(`resource:${payload.resourceId}`);

      client.emit('queue-snapshot', snapshot);
    } catch (error) {
      console.log('join-queue: ', error);
      this.throwSocketError(error);
    }
  }

  @SubscribeMessage('send-chat-message')
  async handleSendChatMessage(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: SendChatPayload,
  ) {
    if (!client.data.user) {
      client.disconnect();
      return;
    }
    try {
      const message = await this.chatService.sendMessage(
        {
          userId: client.data.user.sub,
          roles: client.data.user.roles,
        },
        {
          bookingId: payload.bookingId,
          text: payload.text,
          kind: payload.kind,
        },
      );

      if (await this.pruneBookingRoom(message.bookingId)) {
        this.server
          .to(`booking:${message.bookingId}`)
          .emit('chat-message', message);
      }

      return message;
    } catch (error) {
      console.error('send-chat-message:', error);
      this.throwSocketError(error);
    }
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    payload: {
      bookingId: string;
      isTyping: boolean;
    },
  ) {
    const user = client.data.user;

    if (!user) {
      client.disconnect();
      return;
    }

    try {
      await this.chatService.assertCanAccessBooking(
        {
          userId: user.sub,
          roles: user.roles,
        },
        payload.bookingId,
      );

      if (await this.pruneBookingRoom(payload.bookingId)) {
        client.to(`booking:${payload.bookingId}`).emit('chat-typing', {
          bookingId: payload.bookingId,
          userId: user.sub,
          isTyping: payload.isTyping,
        });
      }
    } catch (error) {
      this.throwSocketError(error);
    }
  }
}

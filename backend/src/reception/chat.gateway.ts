import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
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
import { PermissionsService } from '../auth/permissions.service';
import type { RequiredPermission } from '../auth/decorators/permissions.decorator';
import { AUTHORIZATION_CHANGED_EVENT } from '../auth/authorization.events';
import type { AuthorizationChangedEvent } from '../auth/authorization.events';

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
export class ChatGateway implements OnGatewayConnection, OnGatewayInit {
  private readonly logger = new Logger(ChatGateway.name);

  @WebSocketServer()
  server!: AuthenticatedServer;

  constructor(
    private readonly chatService: ChatService,
    private readonly jwtService: JwtService,
    private readonly queueService: QueueService,
    private readonly resourcesService: ResourcesService,
    private readonly permissionsService: PermissionsService,
  ) {}

  private throwSocketError(error: unknown): never {
    if (error instanceof HttpException) {
      throw new WsException(error.message);
    }

    throw error;
  }

  private async authorizeCurrentUser(
    client: AuthenticatedSocket,
    requirements: readonly RequiredPermission[],
  ) {
    const cachedUser = client.data.user;

    if (!cachedUser) {
      client.disconnect();
      return null;
    }

    const currentUser = await this.permissionsService.assertAll(
      cachedUser.sub,
      requirements,
    );
    if ((cachedUser.authVersion ?? 0) !== currentUser.authVersion) {
      client.disconnect(true);
      return null;
    }

    client.data.user = {
      ...cachedUser,
      email: currentUser.email,
      roles: currentUser.roles,
    };

    return {
      userId: currentUser.id,
      roles: currentUser.roles,
    };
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
            const currentUser = await this.permissionsService.assertAll(
              user.sub,
              [{ action: 'read', resource: 'chat' }],
            );
            if ((user.authVersion ?? 0) !== currentUser.authVersion) {
              socket.disconnect(true);
              return;
            }
            await this.chatService.assertCanAccessBooking(
              { userId: currentUser.id, roles: currentUser.roles },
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

  @OnEvent(AUTHORIZATION_CHANGED_EVENT)
  async handleAuthorizationChanged(event: AuthorizationChangedEvent) {
    try {
      const userIds = [...new Set(event.userIds)];
      const socketGroups = await Promise.all(
        userIds.map((userId) =>
          this.server.in(`user:${userId}`).fetchSockets(),
        ),
      );

      socketGroups.flat().forEach((socket) => socket.disconnect(true));
    } catch (error) {
      this.logger.error(
        'Could not revoke sockets after an authorization change',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  afterInit(server: AuthenticatedServer) {
    server.use((client, next) => {
      void this.authenticate(client).then(
        () => next(),
        () => next(new Error('Unauthorized')),
      );
    });
  }

  private async authenticate(client: AuthenticatedSocket) {
    const auth = client.handshake.auth as Record<string, unknown>;
    const token = auth.token;

    if (!token || typeof token !== 'string') {
      throw new ForbiddenException('Access token is required');
    }

    const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

    if (
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.email !== 'string' ||
      !payload.email ||
      !Array.isArray(payload.roles) ||
      !payload.roles.every((role) => typeof role === 'string')
    ) {
      throw new ForbiddenException('Invalid access token');
    }

    const currentUser = await this.permissionsService.assertAll(
      payload.sub,
      [],
    );
    if ((payload.authVersion ?? 0) !== currentUser.authVersion) {
      throw new ForbiddenException('Session has expired');
    }
    client.data.user = {
      ...payload,
      email: currentUser.email,
      roles: currentUser.roles,
    };
    await client.join(`user:${payload.sub}`);
  }

  handleConnection(client: AuthenticatedSocket) {
    const user = client.data.user;
    if (!user) {
      client.disconnect();
      return;
    }
    if (typeof user.exp === 'number') {
      const timer = setTimeout(
        () => client.disconnect(),
        Math.min(Math.max(0, user.exp * 1000 - Date.now()), 2147483647),
      );
      timer.unref();
      client.once('disconnect', () => clearTimeout(timer));
    }
  }

  @SubscribeMessage('join-chat')
  async handleJoinChat(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: JoinChatPayload,
  ) {
    try {
      const actor = await this.authorizeCurrentUser(client, [
        { action: 'read', resource: 'chat' },
      ]);
      if (!actor) return;

      const messages = await this.chatService.getHistory(
        actor,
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
      const actor = await this.authorizeCurrentUser(client, [
        { action: 'read', resource: 'queue' },
      ]);
      if (!actor) return;

      const hasStaffAccess = actor.roles.some(
        (role) => role === 'admin' || role === 'receptionist',
      );
      if (!hasStaffAccess) {
        if (!actor.roles.includes('doctor')) {
          throw new ForbiddenException('you cannot view this queue');
        }
        const resource = await this.resourcesService.findDoctorResourceByUserId(
          actor.userId,
        );

        if (resource.id !== payload.resourceId) {
          throw new ForbiddenException('you cannot view this queue');
        }
      }
      const snapshot = await this.queueService.getQueueSnapshot(
        actor,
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
    try {
      const actor = await this.authorizeCurrentUser(client, [
        { action: 'create', resource: 'chat' },
      ]);
      if (!actor) return;

      const message = await this.chatService.sendMessage(actor, {
        bookingId: payload.bookingId,
        text: payload.text,
        kind: payload.kind,
      });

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
    try {
      const actor = await this.authorizeCurrentUser(client, [
        { action: 'create', resource: 'chat' },
      ]);
      if (!actor) return;

      await this.chatService.assertCanAccessBooking(actor, payload.bookingId);

      if (await this.pruneBookingRoom(payload.bookingId)) {
        client.to(`booking:${payload.bookingId}`).emit('chat-typing', {
          bookingId: payload.bookingId,
          userId: actor.userId,
          isTyping: payload.isTyping,
        });
      }
    } catch (error) {
      this.throwSocketError(error);
    }
  }
}

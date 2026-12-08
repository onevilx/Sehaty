import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { HttpException, Injectable, Logger, Optional } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { PermissionsService } from '../auth/permissions.service';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

export abstract class CirclePresenceAccess {
  abstract findAcceptedFriendIds(userId: string): Promise<string[]>;
  abstract isAcceptedFriend(userId: string, friendId: string): Promise<boolean>;
}

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
@Injectable()
export class AppGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(AppGateway.name);

  private readonly publishedOnlineUsers = new Set<string>();
  private readonly presenceUpdates = new Map<string, Promise<void>>();
  private warnedMissingCircleAccess = false;

  constructor(
    private readonly permissions: PermissionsService,
    @Optional() private readonly circleAccess?: CirclePresenceAccess,
  ) {}

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    const userId = this.verifiedUserId(client);
    if (userId) void this.notifyPresenceChange(userId);
  }

  handleDisconnect(client: Socket) {

    const userId = this.verifiedUserId(client);
    if (userId) void this.notifyPresenceChange(userId);
  }

  private verifiedUserId(socket: { data: { user?: Partial<JwtPayload> } }) {
    const sub = socket.data.user?.sub;
    return typeof sub === 'string' && sub.length > 0 ? sub : undefined;
  }

  private hasCurrentIdentity(
    socket: { data: { user?: Partial<JwtPayload> }; rooms: Set<string> },
    userId: string,
  ) {
    const user = socket.data.user;
    return (
      this.verifiedUserId(socket) === userId &&
      socket.rooms.has(`user:${userId}`) &&
      !(typeof user?.exp === 'number' && user.exp * 1000 <= Date.now())
    );
  }

  notifyPresenceChange(userId: string): Promise<void> {
    if (!userId || !this.server) return Promise.resolve();
    if (!this.circleAccess) {
      if (!this.warnedMissingCircleAccess) {
        this.warnedMissingCircleAccess = true;
        this.logger.warn(
          'Circle presence delivery disabled: accepted-friend access provider is not configured',
        );
      }
      return Promise.resolve();
    }

    const previous = this.presenceUpdates.get(userId) ?? Promise.resolve();
    const update = previous
      .then(() => this.deliverPresenceChange(userId))
      .catch(() => {
        this.logger.error('Could not deliver authorized Circle presence');
      });
    this.presenceUpdates.set(userId, update);
    void update.then(() => {
      if (this.presenceUpdates.get(userId) === update) {
        this.presenceUpdates.delete(userId);
      }
    });
    return update;
  }

  private async deliverPresenceChange(userId: string) {
    const access = this.circleAccess!;

    const online = (await this.readOnlineUserIds([userId])).length > 0;
    if (online === this.publishedOnlineUsers.has(userId)) return;

    const friends = await access.findAcceptedFriendIds(userId);
    for (const friendId of new Set(friends)) {
      if (!friendId || friendId === userId) continue;
      try {
        const sockets = await this.server.in(`user:${friendId}`).fetchSockets();

        await this.permissions.assertAll(friendId, []);
        const accepted = await access.isAcceptedFriend(userId, friendId);
        if (!accepted) continue;
        for (const socket of sockets) {
          if (this.hasCurrentIdentity(socket, friendId)) {
            socket.emit('circle.presence', { user_id: userId, online });
          }
        }
      } catch {

        this.logger.error('Could not verify Circle presence recipient');
      }
    }
    if (online) this.publishedOnlineUsers.add(userId);
    else this.publishedOnlineUsers.delete(userId);
  }

  async getOnlineUserIds(userIds: string[]): Promise<string[]> {
    const requestedIds = [...new Set(userIds.filter((id) => id.length > 0))];
    if (!requestedIds.length || !this.server) return [];

    try {
      return await this.readOnlineUserIds(requestedIds);
    } catch {
      this.logger.error('Could not resolve authenticated Circle presence');
      return [];
    }
  }

  private async readOnlineUserIds(requestedIds: string[]): Promise<string[]> {

    const sockets = await this.server
      .in(requestedIds.map((id) => `user:${id}`))
      .fetchSockets();
    const requested = new Set(requestedIds);
    const online = new Set<string>();
    for (const socket of sockets) {
      const userId = this.verifiedUserId(socket);
      if (
        !userId ||
        !requested.has(userId) ||
        !this.hasCurrentIdentity(socket, userId)
      ) {
        continue;
      }
      online.add(userId);
    }

    return requestedIds.filter((id) => online.has(id));
  }

  async emitToUser(userId: string, event: string, payload: unknown) {

    const resource = {
      notification: 'notification',
      'booking.updated': 'booking',
      'analytics.updated': 'analytics',
      'queue-status-updated': 'queue',
    }[event];
    if (resource) {
      try {
        await this.permissions.assertAll(userId, [
          { action: 'read', resource },
        ]);
      } catch (error) {
        if (!(
          error instanceof HttpException &&
          [401, 403].includes(error.getStatus())
        )) {
          this.logger.error('Could not verify personal event permission');
        }
        return;
      }
    }
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  emitToRoom(room: string, event: string, payload: unknown) {
    this.server.to(room).emit(event, payload);
  }

  emitToAll(event: string, payload: unknown) {
    this.server.emit(event, payload);
  }
}

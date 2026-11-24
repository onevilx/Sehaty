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

/**
 * Backend-only integration point for Dev2's Friendship persistence.
 * Both methods must query CURRENT ACCEPTED pairs, never a cached friend list.
 * GatewayModule supplies the Prisma implementation. Delivery fails closed if
 * the provider is absent; client IDs, clinic membership and pending invitations
 * never establish friendship authorization.
 */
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
  // Transition history only; actual presence always comes from Socket.IO rooms.
  // Offline users are removed, so this does not grow with historical accounts.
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
    // Socket.IO has already removed the disconnected socket from its rooms.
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

  /** Backend-only lifecycle helper; never exposed as a socket event. */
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

    // Serialize per identity, not globally. A disconnect/reconnect during a slow
    // lookup is processed afterwards against the latest adapter membership.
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
    // Unlike the public fail-closed lookup, adapter errors must NOT be converted
    // into an OFFLINE broadcast. Preserve the last delivered state on failure.
    const online = (await this.readOnlineUserIds([userId])).length > 0;
    if (online === this.publishedOnlineUsers.has(userId)) return;

    const friends = await access.findAcceptedFriendIds(userId);
    for (const friendId of new Set(friends)) {
      if (!friendId || friendId === userId) continue;
      try {
        const sockets = await this.server.in(`user:${friendId}`).fetchSockets();
        // Account validity and relationship authorization are checked afresh; no
        // await between the final relationship check and the minimal emission.
        await this.permissions.assertAll(friendId, []);
        const accepted = await access.isAcceptedFriend(userId, friendId);
        if (!accepted) continue;
        for (const socket of sockets) {
          if (this.hasCurrentIdentity(socket, friendId)) {
            socket.emit('circle.presence', { user_id: userId, online });
          }
        }
      } catch {
        // A deleted recipient or failed authorization must not prevent delivery
        // to other accepted friends or reject the socket lifecycle callback.
        this.logger.error('Could not verify Circle presence recipient');
      }
    }
    if (online) this.publishedOnlineUsers.add(userId);
    else this.publishedOnlineUsers.delete(userId);
  }

  /** Backend-only. Callers must first authorize the requested Circle peers. */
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
    // The shared ChatGateway middleware verifies JWT/current account identity
    // before accepting connections into these rooms. Reuse Socket.IO's live
    // membership tracking so multiple tabs and disconnect cleanup stay exact.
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
    // These Dev5 events can reach sockets connected before a grant was revoked.
    // Personal-room membership alone is not permission to keep receiving them.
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
        return; // Fail closed; notification persistence remains available later.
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

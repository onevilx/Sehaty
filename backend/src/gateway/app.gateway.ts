import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { HttpException, Injectable, Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { PermissionsService } from '../auth/permissions.service';

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
@Injectable()
export class AppGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(AppGateway.name);
  constructor(private readonly permissions: PermissionsService) {}

  @WebSocketServer()
  server!: Server;

  handleConnection(client: Socket) {
    console.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    console.log(`Client disconnected: ${client.id}`);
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

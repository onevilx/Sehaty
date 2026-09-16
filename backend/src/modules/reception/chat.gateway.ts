import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '../../auth/interfaces/jwt-payload.interface';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';

type AuthenticatedSocket = Socket & { 
  data: {
    user: JwtPayload; 
  }; 
};

interface JoinChatPayload {
  bookingId: string;
  lastSeenMessageId?: string;
}

type  SendChatPayload =  SendChatMessageDto;


@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
  private readonly chatService: ChatService,
  private readonly jwtService: JwtService,
) {}

  async handleConnection(client: AuthenticatedSocket) {
  const token = client.handshake.auth?.token;

  if (!token || typeof token !== 'string') {
    client.disconnect();
    return;
  }

  try {
    const payload = await this.jwtService.verifyAsync<JwtPayload>(token);

    if (!payload.sub || !payload.email || !Array.isArray(payload.roles)) {
      client.disconnect();
      return;
    }

    client.data.user = payload;
    client.join(`user:${payload.sub}`);
  } catch {
    client.disconnect();
  }
}

  @SubscribeMessage('join-chat')
  async handleJoinChat(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinChatPayload,
  ) {
    const room = `booking:${payload.bookingId}`;
    await client.join(room);

    const messages = await this.chatService.getHistory(
      payload.bookingId,
      payload.lastSeenMessageId,
    );

    client.emit('chat-history', {
      bookingId: payload.bookingId,
      messages,
    });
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
      { userId: client.data.user.sub },
      {
        bookingId: payload.bookingId,
        text: payload.text,
        kind: payload.kind,
      },
    );

    this.server.to(`booking:${message.bookingId}`).emit('chat-message', message);

    return message;
  } catch (error) {
    console.error('send-chat-message:', error);
    throw error;
  }
}

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    payload: {
      bookingId: string;
      isTyping: boolean;
    },
  ) {
  client.to(`booking:${payload.bookingId}`).emit('chat-typing', {
      bookingId: payload.bookingId,
      userId: client.data.user.sub,
      isTyping: payload.isTyping,
});
  }
}
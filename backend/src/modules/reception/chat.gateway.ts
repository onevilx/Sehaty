import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service';
import { SendChatMessageDto } from './dto/send-chat-msg.dto';

interface JoinChatPayload {
  bookingId: string;
  lastSeenMessageId?: string;
}

interface SendChatPayload extends SendChatMessageDto {
  userId: string;
}

@WebSocketGateway({
  cors: { origin: '*', credentials: true },
  namespace: '/',
})
export class ChatGateway {
  @WebSocketServer()
  server: Server;

  constructor(private readonly chatService: ChatService) {}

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
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: SendChatPayload,
  ) {
    const message = await this.chatService.sendMessage(
      { userId: payload.userId },
      {
        bookingId: payload.bookingId,
        text: payload.text,
        kind: payload.kind,
      },
    );

    this.server.to(`booking:${message.bookingId}`).emit('chat-message', message);

    return message;
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: {
      bookingId: string;
      userId: string;
      isTyping: boolean;
    },
  ) {
    client.to(`booking:${payload.bookingId}`).emit('chat-typing', payload);
  }
}
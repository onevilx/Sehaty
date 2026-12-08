export type ChatMessageKind = "text" | "doc_request" | "system";

export interface ChatMessage {
  id: string;
  bookingId: string;
  sessionId: string;
  senderId: string;
  text: string;
  kind: ChatMessageKind;
  sentAt: string;
}

export interface ChatHistoryPayload {
  bookingId: string;
  messages: ChatMessage[];
}

export interface ChatTypingPayload {
  bookingId: string;
  userId: string;
  isTyping: boolean;
}

export interface ChatExceptionPayload {
  status?: string;
  message?: string;
}


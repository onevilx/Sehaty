import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "../../auth/AuthContext";
import { useSocket } from "../../hooks/useSocket";
import type {
  ChatExceptionPayload,
  ChatHistoryPayload,
  ChatMessage,
  ChatTypingPayload,
} from "./chat-types";

const SEND_TIMEOUT_MS = 8_000;
const TYPING_EXPIRY_MS = 3_000;

function mergeMessages(
  current: ChatMessage[],
  incoming: ChatMessage[],
): ChatMessage[] {
  const byId = new Map(current.map((message) => [message.id, message]));

  for (const message of incoming) {
    byId.set(message.id, message);
  }

  return [...byId.values()].sort(
    (left, right) =>
      new Date(left.sentAt).getTime() - new Date(right.sentAt).getTime(),
  );
}

export function useReceptionChat(bookingId: string | null) {
  const socket = useSocket();
  const { user, hasPermission } = useAuth();
  const currentUserId = user?.id ?? null;
  const canReadChat = hasPermission("read", "chat");
  const canSendChat = hasPermission("create", "chat");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [isPatientTyping, setIsPatientTyping] = useState(false);
  const lastSeenMessageIdRef = useRef<string | undefined>(undefined);
  const typingExpiryRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMessages([]);
    setChatError(null);
    setIsPatientTyping(false);
    lastSeenMessageIdRef.current = undefined;

    if (!bookingId || !canReadChat) {
      setIsLoadingHistory(false);
      return;
    }

    setIsLoadingHistory(true);

    const rememberLatestMessage = (nextMessages: ChatMessage[]) => {
      lastSeenMessageIdRef.current = nextMessages.at(-1)?.id;
      return nextMessages;
    };

    const handleHistory = (payload: ChatHistoryPayload) => {
      if (payload.bookingId !== bookingId) return;

      setMessages((current) =>
        rememberLatestMessage(mergeMessages(current, payload.messages)),
      );
      setIsLoadingHistory(false);
      setChatError(null);
    };

    const handleMessage = (message: ChatMessage) => {
      if (message.bookingId !== bookingId) return;

      setMessages((current) =>
        rememberLatestMessage(mergeMessages(current, [message])),
      );
      setChatError(null);
    };

    const handleTyping = (payload: ChatTypingPayload) => {
      if (payload.bookingId !== bookingId || payload.userId === currentUserId) {
        return;
      }

      if (typingExpiryRef.current) clearTimeout(typingExpiryRef.current);
      setIsPatientTyping(payload.isTyping);

      if (payload.isTyping) {
        typingExpiryRef.current = setTimeout(
          () => setIsPatientTyping(false),
          TYPING_EXPIRY_MS,
        );
      }
    };

    const handleException = (payload: ChatExceptionPayload) => {
      setIsLoadingHistory(false);
      setChatError(payload.message || "The conversation could not be updated.");
    };

    const joinChat = () => {
      socket.emit("join-chat", {
        bookingId,
        ...(lastSeenMessageIdRef.current
          ? { lastSeenMessageId: lastSeenMessageIdRef.current }
          : {}),
      });
    };

    socket.on("chat-history", handleHistory);
    socket.on("chat-message", handleMessage);
    socket.on("chat-typing", handleTyping);
    socket.on("exception", handleException);
    socket.on("connect", joinChat);

    if (socket.connected) joinChat();

    return () => {
      socket.off("chat-history", handleHistory);
      socket.off("chat-message", handleMessage);
      socket.off("chat-typing", handleTyping);
      socket.off("exception", handleException);
      socket.off("connect", joinChat);
      if (typingExpiryRef.current) clearTimeout(typingExpiryRef.current);
    };
  }, [bookingId, canReadChat, currentUserId, socket]);

  const sendMessage = useCallback(
    async (text: string): Promise<boolean> => {
      const cleanText = text.trim();

      if (
        !bookingId ||
        !canSendChat ||
        !cleanText ||
        !socket.connected ||
        isSending
      ) {
        return false;
      }

      setIsSending(true);
      setChatError(null);

      try {
        const message = (await socket
          .timeout(SEND_TIMEOUT_MS)
          .emitWithAck("send-chat-message", {
            bookingId,
            text: cleanText,
            kind: "text",
          })) as ChatMessage;

        setMessages((current) => mergeMessages(current, [message]));
        lastSeenMessageIdRef.current = message.id;
        return true;
      } catch {
        setChatError("The reply could not be sent. Please try again.");
        return false;
      } finally {
        setIsSending(false);
      }
    },
    [bookingId, canSendChat, isSending, socket],
  );

  const sendTyping = useCallback(
    (isTyping: boolean) => {
      if (!bookingId || !canSendChat || !socket.connected) return;
      socket.emit("typing", { bookingId, isTyping });
    },
    [bookingId, canSendChat, socket],
  );

  const clearChatError = useCallback(() => setChatError(null), []);

  return {
    currentUserId,
    messages,
    isLoadingHistory,
    isSending,
    chatError,
    isPatientTyping,
    canReadChat,
    canSendChat,
    sendMessage,
    sendTyping,
    clearChatError,
  };
}


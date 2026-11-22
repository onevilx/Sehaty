import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ChatHistoryPayload,
  ChatMessage,
  ChatTypingPayload,
} from "./chat-types";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useSocket: vi.fn(),
  emit: vi.fn(),
  emitWithAck: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../hooks/useSocket", () => ({
  useSocket: mocks.useSocket,
}));

import { useReceptionChat } from "./useReceptionChat";

type EventHandler = (payload: never) => void;

function createSocketMock() {
  const handlers = new Map<string, Set<EventHandler>>();
  const socket = {
    connected: true,
    emit: mocks.emit,
    on: vi.fn((event: string, handler: EventHandler) => {
      const eventHandlers = handlers.get(event) ?? new Set<EventHandler>();
      eventHandlers.add(handler);
      handlers.set(event, eventHandlers);
      return socket;
    }),
    off: vi.fn((event: string, handler: EventHandler) => {
      handlers.get(event)?.delete(handler);
      return socket;
    }),
    timeout: vi.fn(() => ({ emitWithAck: mocks.emitWithAck })),
  };

  return {
    socket,
    dispatch(event: string, payload?: unknown) {
      for (const handler of handlers.get(event) ?? []) {
        handler(payload as never);
      }
    },
  };
}

const patientMessage: ChatMessage = {
  id: "message-1",
  bookingId: "booking-1",
  sessionId: "session-1",
  senderId: "patient-1",
  text: "I uploaded the clearer document.",
  kind: "text",
  sentAt: "2026-11-17T09:30:00.000Z",
};

describe("useReceptionChat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({
      user: { id: "reception-user" },
      hasPermission: vi.fn().mockReturnValue(true),
    });
  });

  it("joins the selected booking and stores its history", () => {
    const { socket, dispatch } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);

    const { result } = renderHook(() => useReceptionChat("booking-1"));

    expect(mocks.emit).toHaveBeenCalledWith("join-chat", {
      bookingId: "booking-1",
    });

    act(() => {
      dispatch("chat-history", {
        bookingId: "booking-1",
        messages: [patientMessage],
      } satisfies ChatHistoryPayload);
    });

    expect(result.current.messages).toEqual([patientMessage]);
    expect(result.current.isLoadingHistory).toBe(false);
  });

  it("ignores other bookings and de-duplicates broadcast and ack messages", async () => {
    const { socket, dispatch } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);
    mocks.emitWithAck.mockResolvedValue(patientMessage);

    const { result } = renderHook(() => useReceptionChat("booking-1"));

    act(() => {
      dispatch("chat-message", {
        ...patientMessage,
        id: "other-message",
        bookingId: "booking-2",
      });
      dispatch("chat-message", patientMessage);
    });

    await act(async () => {
      await result.current.sendMessage("I will review it now.");
    });

    expect(result.current.messages).toEqual([patientMessage]);
    expect(mocks.emitWithAck).toHaveBeenCalledWith("send-chat-message", {
      bookingId: "booking-1",
      text: "I will review it now.",
      kind: "text",
    });
  });

  it("recovers only messages after the latest known message on reconnect", () => {
    const { socket, dispatch } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);
    renderHook(() => useReceptionChat("booking-1"));

    act(() => dispatch("chat-message", patientMessage));
    mocks.emit.mockClear();
    act(() => dispatch("connect"));

    expect(mocks.emit).toHaveBeenCalledWith("join-chat", {
      bookingId: "booking-1",
      lastSeenMessageId: "message-1",
    });
  });

  it("shows typing only for the other participant in this booking", () => {
    const { socket, dispatch } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);
    const { result } = renderHook(() => useReceptionChat("booking-1"));

    act(() => {
      dispatch("chat-typing", {
        bookingId: "booking-1",
        userId: "reception-user",
        isTyping: true,
      } satisfies ChatTypingPayload);
    });
    expect(result.current.isPatientTyping).toBe(false);

    act(() => {
      dispatch("chat-typing", {
        bookingId: "booking-1",
        userId: "patient-1",
        isTyping: true,
      } satisfies ChatTypingPayload);
    });
    expect(result.current.isPatientTyping).toBe(true);
  });

  it("keeps the draft retryable when sending fails", async () => {
    const { socket } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);
    mocks.emitWithAck.mockRejectedValue(new Error("timeout"));
    const { result } = renderHook(() => useReceptionChat("booking-1"));

    await act(async () => {
      await expect(
        result.current.sendMessage("Please try again."),
      ).resolves.toBe(false);
    });

    await waitFor(() => {
      expect(result.current.chatError).toBe(
        "The reply could not be sent. Please try again.",
      );
    });
  });

  it("does not join or send when the current permission set denies chat", async () => {
    const { socket } = createSocketMock();
    mocks.useSocket.mockReturnValue(socket);
    mocks.useAuth.mockReturnValue({
      user: { id: "reception-user" },
      hasPermission: vi.fn().mockReturnValue(false),
    });

    const { result } = renderHook(() => useReceptionChat("booking-1"));

    expect(mocks.emit).not.toHaveBeenCalledWith("join-chat", expect.anything());
    await expect(result.current.sendMessage("Not allowed")).resolves.toBe(
      false,
    );
    expect(mocks.emitWithAck).not.toHaveBeenCalled();
  });
});

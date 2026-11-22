import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReceptionVisits } from "./useReceptionVisits";

const request = vi.hoisted(() => vi.fn());
const socketMocks = vi.hoisted(() => {
  const listeners = new Map<string, (...args: never[]) => void>();
  return {
    listeners,
    socket: {
      on: vi.fn((event: string, handler: (...args: never[]) => void) => {
        listeners.set(event, handler);
      }),
      off: vi.fn((event: string) => listeners.delete(event)),
    },
  };
});

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => request,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));
vi.mock("../../hooks/useSocket", () => ({
  useSocket: () => socketMocks.socket,
}));

describe("useReceptionVisits realtime recovery", () => {
  beforeEach(() => {
    request.mockReset();
    socketMocks.listeners.clear();
    socketMocks.socket.on.mockClear();
    socketMocks.socket.off.mockClear();
  });

  it("reloads visits after a booking update and after reconnecting", async () => {
    request
      .mockResolvedValueOnce({ items: [{ id: "booking-1" }], total: 1 })
      .mockResolvedValueOnce({ items: [{ id: "booking-2" }], total: 1 })
      .mockResolvedValueOnce({ items: [{ id: "booking-3" }], total: 1 });

    const { result } = renderHook(() => useReceptionVisits());
    await waitFor(() =>
      expect(result.current.visits).toEqual([{ id: "booking-1" }]),
    );

    act(() => {
      socketMocks.listeners.get("booking.updated")?.({
        bookingId: "booking-2",
        resourceId: "resource-1",
        status: "IN_PROGRESS",
      } as never);
    });
    await waitFor(() =>
      expect(result.current.visits).toEqual([{ id: "booking-2" }]),
    );

    act(() => socketMocks.listeners.get("connect")?.());
    await waitFor(() =>
      expect(result.current.visits).toEqual([{ id: "booking-3" }]),
    );
  });
});

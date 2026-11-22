import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useReceptionReviews } from "./useReceptionReviews";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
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
vi.mock("../../hooks/useSocket", () => ({
  useSocket: () => socketMocks.socket,
}));

describe("useReceptionReviews", () => {
  beforeEach(() => {
    request.mockReset();
    socketMocks.listeners.clear();
    socketMocks.socket.on.mockClear();
    socketMocks.socket.off.mockClear();
  });

  it("reloads the source when refreshed and ignores an obsolete response", async () => {
    let finishFirst!: (value: unknown) => void;
    request.mockReset();
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    request.mockResolvedValueOnce({ items: [{ id: "current-booking" }] });
    const { result, unmount } = renderHook(() => useReceptionReviews());
    act(() => result.current.refresh());
    await waitFor(() =>
      expect(result.current.bookings).toEqual([{ id: "current-booking" }]),
    );
    await act(async () => finishFirst({ items: [{ id: "outdated-booking" }] }));
    expect(result.current.bookings).toEqual([{ id: "current-booking" }]);
    expect(request).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("refreshes on booking updates and reconnects to recover missed changes", async () => {
    request
      .mockResolvedValueOnce({ items: [{ id: "booking-1" }], total: 1 })
      .mockResolvedValueOnce({ items: [{ id: "booking-2" }], total: 1 })
      .mockResolvedValueOnce({ items: [{ id: "booking-3" }], total: 1 });

    const { result } = renderHook(() => useReceptionReviews());
    await waitFor(() =>
      expect(result.current.bookings).toEqual([{ id: "booking-1" }]),
    );

    act(() => {
      socketMocks.listeners.get("booking-updated")?.({
        bookingId: "booking-2",
        resourceId: "resource-1",
        status: "APPROVED",
      } as never);
    });
    await waitFor(() =>
      expect(result.current.bookings).toEqual([{ id: "booking-2" }]),
    );

    act(() => socketMocks.listeners.get("connect")?.());
    await waitFor(() =>
      expect(result.current.bookings).toEqual([{ id: "booking-3" }]),
    );
  });
});

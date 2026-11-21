import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SocketContext } from "./useSocket";
import { useBookingUpdates } from "./useBookingUpdates";

describe("Doctor booking refresh and recovery", () => {
  let handlers: Map<string, (...args: any[]) => void>;
  let reload: ReturnType<typeof vi.fn>;
  let socket: any;
  beforeEach(() => {
    vi.useFakeTimers();
    handlers = new Map();
    reload = vi.fn().mockResolvedValue(undefined);
    socket = {
      connected: false,
      on: vi.fn((event, handler) => handlers.set(event, handler)),
      off: vi.fn((event) => handlers.delete(event)),
    };
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const mount = (
    scope: { resourceId?: string; bookingId?: string } = {
      resourceId: "doctor-resource",
    },
  ) =>
    renderHook(() => useBookingUpdates(reload, scope), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <SocketContext.Provider value={socket as Socket}>
          {children}
        </SocketContext.Provider>
      ),
    });
  it("refreshes approval/completion bursts once and filters other doctor resources", async () => {
    mount();
    act(() =>
      handlers.get("booking.updated")!({
        bookingId: "booking-other",
        resourceId: "other",
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).not.toHaveBeenCalled();
    act(() => {
      handlers.get("booking.updated")!({
        bookingId: "booking-a",
        resourceId: "doctor-resource",
        status: "APPROVED",
      });
      handlers.get("booking.updated")!({
        bookingId: "booking-a",
        resourceId: "doctor-resource",
        status: "DONE",
      });
    });
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).toHaveBeenCalledTimes(1);
  });
  it("recovers current data after reconnect even without an event and removes subscriptions on unmount", async () => {
    const view = mount();
    act(() => handlers.get("connect")!());
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => handlers.get("connect")!());
    view.unmount();
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);
  });
  it("does not overlap refreshes and reconciles events arriving during a fetch", async () => {
    let finish!: () => void;
    reload.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    mount({ bookingId: "booking-a" });
    act(() => handlers.get("connect")!());
    await act(() => vi.advanceTimersByTimeAsync(100));
    act(() =>
      handlers.get("booking.updated")!({
        bookingId: "booking-a",
        resourceId: "doctor-resource",
      }),
    );
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await act(() => vi.advanceTimersByTimeAsync(100));
    expect(reload).toHaveBeenCalledTimes(2);
  });
});

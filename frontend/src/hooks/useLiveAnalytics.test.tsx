import { act, cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SocketContext } from "./useSocket";
import { useLiveAnalytics } from "./useLiveAnalytics";

describe("Analytics live reload and recovery", () => {
  let handlers: Map<string, () => void>;
  let reload: ReturnType<typeof vi.fn>;
  let socket: { on: ReturnType<typeof vi.fn>; off: ReturnType<typeof vi.fn> };
  beforeEach(() => {
    vi.useFakeTimers();
    handlers = new Map();
    reload = vi.fn().mockResolvedValue(undefined);
    socket = {
      on: vi.fn((event, handler) => handlers.set(event, handler)),
      off: vi.fn((event) => handlers.delete(event)),
    };
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  function mount() {
    return renderHook(() => useLiveAnalytics(reload), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <SocketContext.Provider value={socket as unknown as Socket}>
          {children}
        </SocketContext.Provider>
      ),
    });
  }
  it("coalesces event bursts and reloads current REST data after reconnect", async () => {
    mount();
    act(() => {
      handlers.get("analytics.updated")!();
      handlers.get("analytics.updated")!();
    });
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => handlers.get("connect")!());
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(reload).toHaveBeenCalledTimes(2);
  });
  it("recovers missed events on the bounded timer and stops all work on unmount", async () => {
    const view = mount();
    await act(() => vi.advanceTimersByTimeAsync(30200));
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => handlers.get("analytics.updated")!());
    view.unmount();
    await act(() => vi.advanceTimersByTimeAsync(60000));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);
  });
  it("pauses hidden tabs and refreshes when visible again", async () => {
    mount();
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");
    await act(() => vi.advanceTimersByTimeAsync(60200));
    expect(reload).not.toHaveBeenCalled();
    visibility.mockReturnValue("visible");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Socket } from "socket.io-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SocketContext } from "../../hooks/useSocket";
import type { Notification } from "../../notifications/NotificationProvider";
import type { PatientBooking } from "./types";
import { usePatientBookings } from "./usePatientBookings";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  auth: {
    user: { id: "patient-a" } as { id: string } | null,
    hasPermission: vi.fn(() => true),
  },
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => mocks.auth }));

const original: PatientBooking = {
  id: "booking-a",
  resourceId: "doctor-a",
  type: "consultation",
  reason: null,
  status: "SUBMITTED",
  createdAt: "2026-11-21T10:00:00Z",
  slot: null,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function notification(
  type = "booking.approved",
  userId = "patient-a",
): Notification {
  return {
    id: "notification-a",
    userId,
    type,
    payload: { bookingId: original.id },
    isRead: false,
    createdAt: "2026-11-21T10:30:00Z",
  };
}

describe("Patient booking live updates", () => {
  let handlers: Map<string, (...args: any[]) => void>;
  let socket: { on: ReturnType<typeof vi.fn>; off: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.user = { id: "patient-a" };
    mocks.auth.hasPermission.mockReturnValue(true);
    handlers = new Map();
    socket = {
      on: vi.fn((event, handler) => handlers.set(event, handler)),
      off: vi.fn((event, handler) => {
        if (handlers.get(event) === handler) handlers.delete(event);
      }),
    };
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/mine") return [original];
      if (path === "/resources/doctor-a") return { name: "Doctor A" };
      if (path === "/booking/booking-a")
        return { ...original, status: "APPROVED" };
      throw new Error("Unexpected request");
    });
  });
  afterEach(cleanup);

  it("refetches authorized booking updates without requiring a notification event", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () =>
      handlers.get("booking.updated")!({
        bookingId: original.id,
        resourceId: original.resourceId,
        status: "APPROVED",
      }),
    );
    await waitFor(() =>
      expect(result.current.bookings[0].status).toBe("APPROVED"),
    );
  });

  it("immediately hides cached records and disconnects listeners after read permission is revoked", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.bookings).toHaveLength(1));
    mocks.request.mockClear();
    mocks.auth.hasPermission.mockReturnValue(false);
    rerender();
    expect(result.current.bookings).toEqual([]);
    expect(result.current.resourceNames).toEqual({});
    expect(result.current.error).toContain("permissions");
    expect(handlers.size).toBe(0);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  function mount() {
    return renderHook(usePatientBookings, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <SocketContext.Provider value={socket as unknown as Socket}>
          {children}
        </SocketContext.Provider>
      ),
    });
  }

  it.each([
    ["booking.approved", "APPROVED"],
    ["booking.rejected", "REJECTED"],
    ["patient.checked_in", "IN_QUEUE"],
    ["consultation.started", "IN_PROGRESS"],
    ["consultation.completed", "DONE"],
  ])("refetches the owned booking after %s", async (type, status) => {
    const second = { ...original, id: "booking-b" };
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/mine") return [original, second];
      if (path === "/booking/booking-a") return { ...original, status };
      return { name: "Doctor A" };
    });
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => handlers.get("notification")!(notification(type)));
    await waitFor(() => expect(result.current.bookings[0].status).toBe(status));
    expect(result.current.bookings[1]).toEqual(second);
    expect(
      mocks.request.mock.calls.filter(([path]) => path === "/booking/mine"),
    ).toHaveLength(1);
    expect(mocks.request).toHaveBeenCalledWith(
      "/booking/booking-a",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("ignores another patient's notifications, unrelated types, and absent IDs", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockClear();
    act(() => {
      const incoming = handlers.get("notification")!;
      incoming(notification("booking.approved", "patient-b"));
      incoming(notification("chat.message.created"));
      incoming(notification("action.completed"));
      incoming({ ...notification(), payload: {} });
      incoming({ ...notification(), payload: { bookingId: "" } });
    });
    expect(mocks.request).not.toHaveBeenCalled();
    expect(result.current.bookings).toEqual([original]);
  });

  it("resyncs all owned bookings after reconnect and recovers an initial failure", async () => {
    mocks.request.mockRejectedValueOnce(new Error("Offline"));
    const { result } = mount();
    await waitFor(() => expect(result.current.error).toBe("Offline"));
    mocks.request.mockImplementation(async (path: string) =>
      path === "/booking/mine"
        ? [{ ...original, status: "DONE" }]
        : { name: "Doctor A" },
    );
    await act(async () => handlers.get("connect")!());
    await waitFor(() => expect(result.current.bookings[0].status).toBe("DONE"));
    expect(result.current.error).toBeNull();
  });

  it("keeps a detail update that arrives before an older initial list response", async () => {
    const list = deferred<PatientBooking[]>();
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/mine") return list.promise;
      if (path === "/booking/booking-a")
        return { ...original, status: "APPROVED" };
      return { name: "Doctor A" };
    });
    const { result } = mount();
    await act(async () => handlers.get("notification")!(notification()));
    await act(async () => list.resolve([original]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.bookings[0].status).toBe("APPROVED");
  });

  it("ignores an older detail response that arrives after a newer status", async () => {
    const stale = deferred<PatientBooking>();
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/booking-a") return stale.promise;
      return { name: "Doctor A" };
    });
    act(() => {
      void handlers.get("notification")!(notification());
    });
    mocks.request.mockImplementation(async (path: string) =>
      path === "/booking/booking-a"
        ? { ...original, status: "DONE" }
        : { name: "Doctor A" },
    );
    await act(async () =>
      handlers.get("notification")!(notification("consultation.completed")),
    );
    await act(async () => stale.resolve({ ...original, status: "APPROVED" }));
    expect(result.current.bookings[0].status).toBe("DONE");
  });

  it("does not let an in-flight detail overwrite a reconnect snapshot", async () => {
    const stale = deferred<PatientBooking>();
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/booking-a") return stale.promise;
      if (path === "/booking/mine") return [{ ...original, status: "DONE" }];
      return { name: "Doctor A" };
    });
    act(() => {
      void handlers.get("notification")!(notification());
    });
    await act(async () => handlers.get("connect")!());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => stale.resolve({ ...original, status: "APPROVED" }));
    expect(result.current.bookings[0].status).toBe("DONE");
  });

  it("reloads the owned list when the affected booking can no longer be read", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/booking-a") throw new Error("Booking not found");
      if (path === "/booking/mine") return [];
      return { name: "Doctor A" };
    });
    await act(async () => handlers.get("notification")!(notification()));
    await waitFor(() => expect(result.current.bookings).toEqual([]));
    expect(result.current.error).toBeNull();
  });

  it("ignores an older list response after reconnect has loaded current data", async () => {
    const stale = deferred<PatientBooking[]>();
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/mine") return stale.promise;
      return { name: "Doctor A" };
    });
    const { result } = mount();
    mocks.request.mockImplementation(async (path: string) =>
      path === "/booking/mine"
        ? [{ ...original, status: "DONE" }]
        : { name: "Doctor A" },
    );
    await act(async () => handlers.get("connect")!());
    await waitFor(() => expect(result.current.bookings[0].status).toBe("DONE"));
    await act(async () => stale.resolve([original]));
    expect(result.current.bookings[0].status).toBe("DONE");
  });

  it("rejects an old patient's list response after changing accounts", async () => {
    const stale = deferred<PatientBooking[]>();
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/mine") return stale.promise;
      return { name: "Doctor A" };
    });
    const { result, rerender } = mount();
    mocks.request.mockResolvedValue([]);
    mocks.auth.user = { id: "patient-b" };
    rerender();
    await act(async () => stale.resolve([original]));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.bookings).toEqual([]);
    expect(result.current.resourceNames).toEqual({});
  });

  it("clears patient data on account change and rejects a late detail response", async () => {
    const stale = deferred<PatientBooking>();
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockImplementation(async (path: string) => {
      if (path === "/booking/booking-a") return stale.promise;
      if (path === "/booking/mine") return [];
      return { name: "Doctor A" };
    });
    act(() => {
      void handlers.get("notification")!(notification());
    });
    mocks.auth.user = { id: "patient-b" };
    rerender();
    await act(async () => stale.resolve({ ...original, status: "APPROVED" }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.bookings).toEqual([]);
    expect(result.current.resourceNames).toEqual({});
  });

  it("clears cached data on logout and makes no further requests", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockClear();
    mocks.auth.user = null;
    rerender();
    expect(result.current.bookings).toEqual([]);
    expect(result.current.resourceNames).toEqual({});
    expect(result.current.loading).toBe(false);
    await act(async () => handlers.get("notification")!(notification()));
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("removes listeners and aborts its requests on unmount", async () => {
    const { result, unmount } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const signal = mocks.request.mock.calls.find(
      ([path]) => path === "/booking/mine",
    )![1].signal;
    const reconnect = handlers.get("connect")!;
    const incoming = handlers.get("notification")!;
    unmount();
    expect(handlers.size).toBe(0);
    expect(signal.aborted).toBe(true);
    mocks.request.mockClear();
    await act(async () => {
      reconnect();
      await incoming(notification());
    });
    expect(mocks.request).not.toHaveBeenCalled();
    expect(socket.off).toHaveBeenCalledWith("connect", reconnect);
  });
});

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReceptionQueue } from "./useReceptionQueue";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  listeners: new Map<string, (...args: any[]) => void>(),
  socket: { connected: false, on: vi.fn(), off: vi.fn(), emit: vi.fn() },
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ hasPermission: () => true }),
}));
vi.mock("../../hooks/useSocket", () => ({ useSocket: () => mocks.socket }));

let status: string;
const resource = {
  id: "resource-a",
  name: "Doctor A",
  type: "DOCTOR",
  status: "ONLINE",
  avgServiceMin: 20,
  createdAt: "2026-11-22T09:00:00Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.listeners.clear();
  mocks.socket.on.mockImplementation((event, handler) =>
    mocks.listeners.set(event, handler),
  );
  mocks.socket.off.mockImplementation((event, handler) => {
    if (mocks.listeners.get(event) === handler) mocks.listeners.delete(event);
  });
  status = "IN_REVIEW";
  mocks.request.mockImplementation(async (url: string) => {
    if (url.startsWith("/resources")) return { items: [resource] };
    if (url.startsWith("/booking?"))
      return {
        items: ["APPROVED", "IN_QUEUE"].includes(status)
          ? [
              {
                id: "booking-a",
                patientName: "Patient A",
                resourceId: resource.id,
                resourceName: resource.name,
                status,
                slotStartAt: "2026-11-22T09:00:00Z",
              },
            ]
          : [],
      };
    if (url === "/queue/resource-a")
      return {
        resource,
        entries:
          status === "IN_QUEUE"
            ? [
                {
                  id: "entry-a",
                  bookingId: "booking-a",
                  status: "WAITING",
                  position: 1,
                  currentRank: 1,
                  peopleAhead: 0,
                  estimatedMinutes: 0,
                },
              ]
            : [],
      };
    throw new Error(`Unexpected endpoint: ${url}`);
  });
});
afterEach(cleanup);

describe("Reception arrivals follow shared booking events", () => {
  it("shows a remotely approved arrival before any queue event and removes it on check-in", async () => {
    const { result, unmount } = renderHook(() => useReceptionQueue());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.approvedArrivals).toEqual([]);
    status = "APPROVED";
    await act(async () =>
      mocks.listeners.get("booking.updated")!({ bookingId: "booking-a" }),
    );
    await waitFor(() =>
      expect(result.current.approvedArrivals).toHaveLength(1),
    );
    status = "IN_QUEUE";
    await act(async () =>
      mocks.listeners.get("booking.updated")!({ bookingId: "booking-a" }),
    );
    await waitFor(() => expect(result.current.approvedArrivals).toEqual([]));
    expect(result.current.resources[0].entries[0].patientName).toBe(
      "Patient A",
    );
    unmount();
    expect(mocks.listeners.has("booking.updated")).toBe(false);
  });
  it("recovers an approval missed while disconnected", async () => {
    const { result } = renderHook(() => useReceptionQueue());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    status = "APPROVED";
    await act(async () => mocks.listeners.get("connect")!());
    await waitFor(() =>
      expect(result.current.approvedArrivals[0]?.id).toBe("booking-a"),
    );
  });
  it("does not restore an older arrival list after a newer cancellation refresh", async () => {
    const { result } = renderHook(() => useReceptionQueue());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    const original = mocks.request.getMockImplementation()!;
    let finish!: (value: unknown) => void;
    mocks.request.mockImplementation((url: string) =>
      status === "APPROVED" && url.startsWith("/booking?")
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : original(url),
    );
    status = "APPROVED";
    act(() =>
      mocks.listeners.get("booking.updated")!({ bookingId: "booking-a" }),
    );
    await waitFor(() => expect(finish).toBeDefined());
    status = "CANCELLED";
    await act(async () =>
      mocks.listeners.get("booking.updated")!({ bookingId: "booking-a" }),
    );
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    await act(async () =>
      finish({
        items: [
          {
            id: "booking-a",
            patientName: "Patient A",
            resourceId: resource.id,
            status: "APPROVED",
          },
        ],
      }),
    );
    expect(result.current.approvedArrivals).toEqual([]);
  });
});

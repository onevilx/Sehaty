import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  NotificationProvider,
  useNotifications,
  type Notification,
} from "./NotificationProvider";
import { ApiError } from "../api/api-client";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  auth: {
    user: { id: "patient-a" } as { id: string } | null,
    isAuthenticated: true,
    hasPermission: vi.fn(),
  },
  handlers: new Map<string, (...args: any[]) => void>(),
  socket: { on: vi.fn(), off: vi.fn() },
}));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../hooks/useSocket", () => ({ useSocket: () => mocks.socket }));
const first: Notification = {
  id: "n-1",
  userId: "patient-a",
  type: "patient.called",
  payload: {},
  isRead: false,
  createdAt: "2026-11-09T10:00:00Z",
};
let serverItems: Notification[];
let serverCount: number;
const mount = () =>
  renderHook(useNotifications, { wrapper: NotificationProvider });
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.handlers.clear();
  mocks.auth.user = { id: "patient-a" };
  mocks.auth.isAuthenticated = true;
  mocks.auth.hasPermission.mockReturnValue(true);
  serverItems = [{ ...first }];
  serverCount = 7;
  mocks.socket.on.mockImplementation((name, handler) => {
    mocks.handlers.set(name, handler);
  });
  mocks.socket.off.mockImplementation((name, handler) => {
    if (mocks.handlers.get(name) === handler) mocks.handlers.delete(name);
  });
  mocks.request.mockImplementation(async (path: string) => {
    if (path === "/notifications/unread-count") return { count: serverCount };
    if (path === "/notifications/read-all") {
      serverCount = 0;
      serverItems = serverItems.map((item) => ({ ...item, isRead: true }));
      return { count: 7 };
    }
    if (path.endsWith("/read")) {
      if (serverItems.some((item) => item.id === first.id && !item.isRead))
        serverCount--;
      serverItems = serverItems.map((item) =>
        item.id === first.id ? { ...item, isRead: true } : item,
      );
      return { ...first, isRead: true };
    }
    return serverItems;
  });
});

describe("NotificationProvider", () => {
  it("does not request notifications or subscribe to live payloads without read permission", async () => {
    mocks.auth.hasPermission.mockReturnValue(false);
    const { result } = mount();
    await act(async () => result.current.reload());
    expect(result.current.canRead).toBe(false);
    expect(result.current.items).toEqual([]);
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.handlers.has("notification")).toBe(false);
  });
  it("clears cached notifications and ignores in-flight results after read access is removed", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    const incoming = mocks.handlers.get("notification")!;
    let resolve!: (value: Notification[]) => void;
    mocks.request.mockImplementation((path: string) => path === "/notifications"
      ? new Promise((done) => { resolve = done; })
      : Promise.resolve({ count: 7 }));
    let pending!: Promise<void>;
    act(() => { pending = result.current.reload(); });
    mocks.auth.hasPermission.mockReturnValue(false);
    rerender();
    await act(async () => {
      incoming({ ...first, id: "late-live" });
      resolve([first]);
      await pending;
    });
    expect(result.current.items).toEqual([]);
    expect(result.current.unreadCount).toBe(0);
    expect(mocks.handlers.has("notification")).toBe(false);
  });
  it("keeps read-only access but blocks both mark-read methods without a write grant", async () => {
    mocks.auth.hasPermission.mockImplementation((action) => action === "read");
    const { result } = mount();
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    mocks.request.mockClear();
    await act(async () => {
      await expect(result.current.markRead(first.id)).rejects.toMatchObject({ status: 403 });
      await expect(result.current.markAllRead()).rejects.toMatchObject({ status: 403 });
    });
    expect(mocks.request).not.toHaveBeenCalled();
    expect(result.current.items[0].isRead).toBe(false);
  });
  it("clears private cached results on an HTTP permission denial", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    mocks.request.mockRejectedValue(new ApiError("Revoked", 403));
    await act(async () => result.current.reload());
    expect(result.current.items).toEqual([]);
    expect(result.current.unreadCount).toBe(0);
    expect(result.current.error).toBe(true);
  });
  it("marks only the clicked notification and leaves another unread", async () => {
    serverItems = [{ ...first }, { ...first, id: "n-2" }];
    serverCount = 2;
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => result.current.markRead("n-1"));
    expect(result.current.items.map(({ id, isRead }) => ({ id, isRead }))).toEqual([
      { id: "n-1", isRead: true }, { id: "n-2", isRead: false },
    ]);
    expect(result.current.unreadCount).toBe(1);
    expect(mocks.request).not.toHaveBeenCalledWith("/notifications/read-all", expect.anything());
  });
  it("loads real items and the total count, including older unread items", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual(serverItems);
    expect(result.current.unreadCount).toBe(7);
  });
  it("persists mark-read and updates the shared count", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.markRead("n-1");
    });
    expect(mocks.request).toHaveBeenCalledWith("/notifications/n-1/read", {
      method: "POST",
    });
    expect(result.current.items[0].isRead).toBe(true);
    expect(result.current.unreadCount).toBe(6);
  });
  it("persists mark-all and clears the unread count", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.markAllRead();
    });
    expect(mocks.request).toHaveBeenCalledWith("/notifications/read-all", {
      method: "POST",
    });
    expect(result.current.items.every((item) => item.isRead)).toBe(true);
    expect(result.current.unreadCount).toBe(0);
  });
  it("ignores foreign-user events and deduplicates repeated own events", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() =>
      mocks.handlers.get("notification")!({
        ...first,
        id: "foreign",
        userId: "patient-b",
      }),
    );
    expect(result.current.items).toHaveLength(1);
    const incoming = { ...first, id: "n-2" };
    serverItems = [incoming, first];
    serverCount = 8;
    await act(async () => {
      mocks.handlers.get("notification")!(incoming);
      mocks.handlers.get("notification")!(incoming);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toHaveLength(2);
    expect(result.current.unreadCount).toBe(8);
  });
  it("reloads missed notifications on reconnect", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    serverItems = [{ ...first, id: "missed" }, first];
    serverCount = 8;
    await act(async () => {
      await mocks.handlers.get("connect")!();
    });
    expect(result.current.items[0].id).toBe("missed");
  });
  it("clears state on logout and ignores a late response", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    let resolve!: (value: Notification[]) => void;
    mocks.request.mockImplementation((path: string) =>
      path === "/notifications"
        ? new Promise((done) => {
            resolve = done;
          })
        : Promise.resolve({ count: 7 }),
    );
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.reload();
    });
    mocks.auth.user = null;
    mocks.auth.isAuthenticated = false;
    rerender();
    await act(async () => {
      resolve([first]);
      await pending;
    });
    expect(result.current.items).toEqual([]);
    expect(result.current.unreadCount).toBe(0);
  });
  it("does not decrement the count again when the same read is repeated", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.markRead("n-1");
      await result.current.markRead("n-1");
    });
    expect(result.current.unreadCount).toBe(6);
    expect(result.current.items[0].isRead).toBe(true);
  });
  it("keeps initial loading active until the item request resolves", async () => {
    let resolve!: (value: Notification[]) => void;
    mocks.request.mockImplementation((path: string) =>
      path === "/notifications"
        ? new Promise((done) => {
            resolve = done;
          })
        : Promise.resolve({ count: 7 }),
    );
    const { result } = mount();
    expect(result.current.loading).toBe(true);
    expect(result.current.items).toEqual([]);
    await act(async () => {
      resolve(serverItems);
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.unreadCount).toBe(7);
  });
  it("preserves cached items and count during a failed refresh, then recovers", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    const original = mocks.request.getMockImplementation();
    mocks.request.mockRejectedValue(new Error("Offline"));
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.error).toBe(true);
    expect(result.current.items).toEqual(serverItems);
    expect(result.current.unreadCount).toBe(7);
    mocks.request.mockImplementation(original!);
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.error).toBe(false);
    expect(result.current.items).toEqual(serverItems);
  });
  it("does not report a successful read when a mutation fails", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.loading).toBe(false));
    mocks.request.mockRejectedValue(new Error("Offline"));
    await act(async () => {
      await expect(result.current.markAllRead()).rejects.toThrow("Offline");
    });
    expect(result.current.items[0].isRead).toBe(false);
    expect(result.current.unreadCount).toBe(7);
  });
  it("exposes an error for failed requests", async () => {
    mocks.request.mockRejectedValue(new Error("Unavailable"));
    const { result } = mount();
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.loading).toBe(false);
  });
});

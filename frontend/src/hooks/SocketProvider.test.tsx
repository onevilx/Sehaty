import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SocketProvider } from "./SocketProvider";
import { useSocket } from "./useSocket";

const mocks = vi.hoisted(() => ({
  io: vi.fn(),
  auth: {
    accessToken: "token-a" as string | null,
    isAuthenticated: true,
    loading: false,
    refreshAccessToken: vi.fn(),
    refreshUser: vi.fn(),
  },
}));

vi.mock("socket.io-client", () => ({ io: mocks.io }));
vi.mock("../auth/AuthContext", () => ({ useAuth: () => mocks.auth }));

function makeSocket() {
  return {
    auth: {} as Record<string, string>,
    sendBuffer: [] as unknown[],
    receiveBuffer: [] as unknown[],
    connect: vi.fn(),
    disconnect: vi.fn(),
    emit: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  };
}

let socket: ReturnType<typeof makeSocket>;
const mountSocket = () =>
  renderHook(() => useSocket(), { wrapper: SocketProvider });

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(mocks.auth, {
    accessToken: "token-a",
    isAuthenticated: true,
    loading: false,
  });
  mocks.auth.refreshUser.mockResolvedValue(undefined);
  socket = makeSocket();
  mocks.io.mockReturnValue(socket);
  socket.connect.mockImplementation(() => {
    expect(socket.auth).toEqual({ token: mocks.auth.accessToken });
  });
});

describe("SocketProvider", () => {
  it("refreshes an expired handshake rejection once, but does not refresh for network failures", async () => {
    mocks.auth.refreshAccessToken.mockResolvedValue("token-a");
    mountSocket();
    const rejected = socket.on.mock.calls.find(
      ([name]) => name === "connect_error",
    )![1];
    await act(async () => rejected(new Error("Transport unavailable")));
    expect(mocks.auth.refreshAccessToken).not.toHaveBeenCalled();
    await act(async () => rejected(new Error("Unauthorized")));
    expect(mocks.auth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
    await act(async () => rejected(new Error("Unauthorized")));
    expect(mocks.auth.refreshAccessToken).toHaveBeenCalledTimes(1);
  });
  it.each([
    { loading: true, isAuthenticated: true, accessToken: "token-a" },
    { loading: false, isAuthenticated: false, accessToken: "token-a" },
    { loading: false, isAuthenticated: true, accessToken: null },
  ])("does not connect before a usable session: %j", (session) => {
    Object.assign(mocks.auth, session);
    mountSocket();
    expect(mocks.io).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ autoConnect: false }),
    );
    expect(socket.connect).not.toHaveBeenCalled();
    expect(socket.auth).toEqual({});
  });

  it("sets the JWT before connecting without emitting legacy auth", () => {
    const { result } = mountSocket();
    expect(result.current).toBe(socket);
    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(socket.auth).toEqual({ token: "token-a" });
    expect(socket.emit).not.toHaveBeenCalled();
  });

  it("shares one connection across consumers", () => {
    const { result } = renderHook(() => [useSocket(), useSocket()], {
      wrapper: SocketProvider,
    });
    expect(result.current[0]).toBe(result.current[1]);
    expect(mocks.io).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
  });

  it("does not reconnect for an unchanged session", () => {
    const { rerender } = mountSocket();
    rerender();
    expect(mocks.io).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(socket.disconnect).not.toHaveBeenCalled();
  });

  it("reconnects with the refreshed token", () => {
    const { rerender } = mountSocket();
    mocks.auth.accessToken = "refreshed-token";
    rerender();
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
    expect(socket.auth).toEqual({ token: "refreshed-token" });
    expect(mocks.io).toHaveBeenCalledTimes(1);
  });

  it("disconnects and clears credentials and buffers on logout", () => {
    const { rerender } = mountSocket();
    socket.sendBuffer.push({ data: ["send-chat-message", "old message"] });
    socket.receiveBuffer.push(["notification", { private: true }]);
    mocks.auth.accessToken = null;
    mocks.auth.isAuthenticated = false;
    rerender();
    expect(socket.disconnect).toHaveBeenCalled();
    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(socket.auth).toEqual({});
    expect(socket.sendBuffer).toEqual([]);
    expect(socket.receiveBuffer).toEqual([]);
  });

  it("clears old buffered events before connecting a new session", () => {
    const { rerender } = mountSocket();
    socket.sendBuffer.push({ data: ["typing", { bookingId: "old-booking" }] });
    socket.receiveBuffer.push(["notification", { private: true }]);
    socket.connect.mockImplementation(() => {
      expect(socket.auth).toEqual({ token: "token-b" });
      expect(socket.sendBuffer).toEqual([]);
      expect(socket.receiveBuffer).toEqual([]);
    });
    mocks.auth.accessToken = "token-b";
    rerender();
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
  });

  it("disconnects and clears authentication when unmounted", () => {
    const { unmount } = mountSocket();
    unmount();
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    expect(socket.auth).toEqual({});
  });

  it("refreshes once after server expiry and retries an unchanged token", async () => {
    mocks.auth.refreshAccessToken.mockResolvedValue("token-a");
    mountSocket();
    const handler = socket.on.mock.calls.find(
      ([name]) => name === "disconnect",
    )![1];
    await act(async () => {
      handler("io server disconnect");
    });
    expect(mocks.auth.refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(socket.connect).toHaveBeenCalledTimes(2);
    await act(async () => {
      handler("io server disconnect");
    });
    expect(mocks.auth.refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it("does not refresh for ordinary transport interruptions", () => {
    mountSocket();
    const handler = socket.on.mock.calls.find(
      ([name]) => name === "disconnect",
    )![1];
    handler("transport close");
    expect(mocks.auth.refreshAccessToken).not.toHaveBeenCalled();
  });

  it("does not reconnect after logout while a refresh is pending", async () => {
    let resolve!: (token: string) => void;
    mocks.auth.refreshAccessToken.mockReturnValue(
      new Promise<string>((done) => {
        resolve = done;
      }),
    );
    const { rerender } = mountSocket();
    const handler = socket.on.mock.calls.find(
      ([name]) => name === "disconnect",
    )![1];
    handler("io server disconnect");
    mocks.auth.accessToken = null;
    mocks.auth.isAuthenticated = false;
    rerender();
    await act(async () => {
      resolve("token-a");
    });
    expect(socket.connect).toHaveBeenCalledTimes(1);
    expect(socket.auth).toEqual({});
  });
});

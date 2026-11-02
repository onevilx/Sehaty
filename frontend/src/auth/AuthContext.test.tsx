import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/api-client";
import { AuthProvider, useAuth } from "./AuthContext";
import type { AuthUser } from "./types";

const authApiMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getPermissions: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  requestAccessTokenRefresh: vi.fn(),
}));

vi.mock("./auth-api", async () => {
  const actual = await vi.importActual<
    typeof import("./auth-api")
  >("./auth-api");

  return {
    ...actual,
    ...authApiMocks,
  };
});

const user: AuthUser = {
  id: "user-1",
  email: "patient@sehaty.test",
  full_name: "Test Patient",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["patient"],
  created_at: "2026-01-01T00:00:00.000Z",
};

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("AuthProvider token lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();

    authApiMocks.getCurrentUser.mockResolvedValue(user);
    authApiMocks.getPermissions.mockResolvedValue({
      roles: ["patient"],
      permissions: [
        { action: "read", resource: "profile" },
      ],
    });
    authApiMocks.requestAccessTokenRefresh.mockResolvedValue({
      access_token: "refreshed-access-token",
    });
    authApiMocks.logout.mockResolvedValue(undefined);
  });

  it("restores a cookie-backed session when session storage is empty", async () => {
    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
    expect(authApiMocks.getCurrentUser).toHaveBeenCalledWith(
      "refreshed-access-token",
    );
    expect(result.current.user).toEqual(user);
    expect(result.current.isAuthenticated).toBe(true);
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBe(
      "refreshed-access-token",
    );
  });

  it("clears local authentication when startup refresh fails", async () => {
    window.sessionStorage.setItem(
      "sehaty.access_token",
      "expired-access-token",
    );
    authApiMocks.getCurrentUser.mockRejectedValue(
      new ApiError("Expired", 401),
    );
    authApiMocks.requestAccessTokenRefresh.mockRejectedValue(
      new ApiError("Refresh failed", 401),
    );

    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBeNull();
  });

  it("shares one refresh request between concurrent callers", async () => {
    window.sessionStorage.setItem(
      "sehaty.access_token",
      "current-access-token",
    );

    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    authApiMocks.requestAccessTokenRefresh.mockClear();

    let resolveRefresh: (
      value: { access_token: string },
    ) => void = () => undefined;
    const pendingRefresh = new Promise<{
      access_token: string;
    }>((resolve) => {
      resolveRefresh = resolve;
    });

    authApiMocks.requestAccessTokenRefresh.mockReturnValue(
      pendingRefresh,
    );

    let firstRefresh!: Promise<string>;
    let secondRefresh!: Promise<string>;

    await act(async () => {
      firstRefresh = result.current.refreshAccessToken();
      secondRefresh = result.current.refreshAccessToken();

      expect(firstRefresh).toBe(secondRefresh);

      resolveRefresh({ access_token: "shared-access-token" });
      await Promise.all([firstRefresh, secondRefresh]);
    });

    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
    expect(result.current.accessToken).toBe("shared-access-token");
  });

  it("calls backend logout and always clears local authentication", async () => {
    window.sessionStorage.setItem(
      "sehaty.access_token",
      "current-access-token",
    );

    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    await act(async () => {
      await result.current.logout();
    });

    expect(authApiMocks.logout).toHaveBeenCalledTimes(1);
    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBeNull();
  });

  it("clears local authentication even when backend logout fails", async () => {
    window.sessionStorage.setItem(
      "sehaty.access_token",
      "current-access-token",
    );
    authApiMocks.logout.mockRejectedValue(
      new Error("Network unavailable"),
    );

    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });

    await act(async () => {
      await expect(result.current.logout()).rejects.toThrow(
        "Network unavailable",
      );
    });

    expect(result.current.user).toBeNull();
    expect(result.current.accessToken).toBeNull();
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBeNull();
  });
});

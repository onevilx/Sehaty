import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/api-client";
import { AuthProvider, useAuth } from "./AuthContext";
import type { AuthUser } from "./types";

const authApiMocks = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getPermissions: vi.fn(),
  login: vi.fn(),
  verifyTwoFactorLogin: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  requestAccessTokenRefresh: vi.fn(),
}));

vi.mock("./auth-api", async () => {
  const actual =
    await vi.importActual<typeof import("./auth-api")>("./auth-api");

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

afterEach(() => cleanup());

async function establishedSession() {
  window.sessionStorage.setItem("sehaty.access_token", "current-access-token");
  const hook = renderHook(() => useAuth(), { wrapper });
  await waitFor(() => expect(hook.result.current.isAuthenticated).toBe(true));
  return hook;
}

describe("AuthProvider token lifecycle", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.sessionStorage.clear();

    authApiMocks.getCurrentUser.mockResolvedValue(user);
    authApiMocks.getPermissions.mockResolvedValue({
      roles: ["patient"],
      permissions: [{ action: "read", resource: "profile" }],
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
    authApiMocks.getCurrentUser.mockRejectedValue(new ApiError("Expired", 401));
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

    let resolveRefresh: (value: { access_token: string }) => void = () =>
      undefined;
    const pendingRefresh = new Promise<{
      access_token: string;
    }>((resolve) => {
      resolveRefresh = resolve;
    });

    authApiMocks.requestAccessTokenRefresh.mockReturnValue(pendingRefresh);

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
    authApiMocks.logout.mockRejectedValue(new Error("Network unavailable"));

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

  it("returns a 2FA challenge without establishing a session", async () => {
    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    authApiMocks.getCurrentUser.mockClear();
    authApiMocks.getPermissions.mockClear();
    authApiMocks.login.mockResolvedValue({
      twofa_required: true,
      challenge_id: "challenge-1",
      expires_at: "2026-11-08T12:05:00.000Z",
    });

    let response: Awaited<ReturnType<typeof result.current.login>>;

    await act(async () => {
      response = await result.current.login({
        email: "patient@sehaty.test",
        password: "correct-password",
      });
    });

    expect(response!).toEqual({
      twofa_required: true,
      challenge_id: "challenge-1",
      expires_at: "2026-11-08T12:05:00.000Z",
    });
    expect(authApiMocks.getCurrentUser).not.toHaveBeenCalled();
    expect(authApiMocks.getPermissions).not.toHaveBeenCalled();
  });

  it("establishes the session after a valid 2FA code", async () => {
    const { result } = renderHook(() => useAuth(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    authApiMocks.getCurrentUser.mockClear();
    authApiMocks.getPermissions.mockClear();
    authApiMocks.verifyTwoFactorLogin.mockResolvedValue({
      user,
      access_token: "two-factor-access-token",
    });

    let authenticatedUser: AuthUser | undefined;

    await act(async () => {
      authenticatedUser = await result.current.verifyTwoFactorLogin({
        challenge_id: "challenge-1",
        code: "123456",
      });
    });

    expect(authApiMocks.verifyTwoFactorLogin).toHaveBeenCalledWith({
      challenge_id: "challenge-1",
      code: "123456",
    });
    expect(authApiMocks.getCurrentUser).toHaveBeenCalledWith(
      "two-factor-access-token",
    );
    expect(authenticatedUser).toEqual(user);
    expect(result.current.user).toEqual(user);
    expect(result.current.accessToken).toBe("two-factor-access-token");
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBe(
      "two-factor-access-token",
    );
  });

  it("reloads current roles and grants without changing refreshUser's identity", async () => {
    authApiMocks.getCurrentUser.mockResolvedValueOnce({
      ...user,
      roles: ["admin"],
    });
    authApiMocks.getPermissions.mockResolvedValueOnce({
      roles: ["admin"],
      permissions: [{ action: "update", resource: "role" }],
    });
    const { result } = await establishedSession();
    const refresh = result.current.refreshUser;
    expect(result.current.hasRole("admin")).toBe(true);
    await act(async () => refresh());
    expect(result.current.roles).toEqual(["patient"]);
    expect(result.current.hasPermission("update", "role")).toBe(false);
    expect(result.current.hasPermission("read", "profile")).toBe(true);
    expect(result.current.refreshUser).toBe(refresh);
  });

  it.each([
    new Error("Network unavailable"),
    new ApiError("Database unavailable", 500),
    new ApiError("Forbidden", 403),
  ])(
    "preserves an established session when a metadata reload fails: %s",
    async (failure) => {
      const { result } = await establishedSession();
      authApiMocks.getCurrentUser.mockRejectedValue(failure);
      await act(async () => {
        await expect(result.current.refreshUser()).rejects.toBe(failure);
      });
      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.user).toEqual(user);
      expect(result.current.hasPermission("read", "profile")).toBe(true);
      expect(window.sessionStorage.getItem("sehaty.access_token")).toBe(
        "current-access-token",
      );
    },
  );

  it("refreshes an expired access token once while reloading metadata", async () => {
    const { result } = await establishedSession();
    const refresh = result.current.refreshUser;
    authApiMocks.getCurrentUser.mockClear();
    authApiMocks.getCurrentUser
      .mockRejectedValueOnce(new ApiError("Expired", 401))
      .mockResolvedValueOnce({ ...user, full_name: "Updated Patient" });
    await act(async () => refresh());
    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
    expect(authApiMocks.getCurrentUser.mock.calls).toEqual([
      ["current-access-token"],
      ["refreshed-access-token"],
    ]);
    expect(result.current.user?.full_name).toBe("Updated Patient");
    expect(result.current.accessToken).toBe("refreshed-access-token");
    expect(result.current.refreshUser).toBe(refresh);
  });

  it("preserves the session when token renewal encounters a temporary network failure", async () => {
    const { result } = await establishedSession();
    const failure = new Error("Network unavailable");
    authApiMocks.getCurrentUser.mockRejectedValue(new ApiError("Expired", 401));
    authApiMocks.requestAccessTokenRefresh.mockRejectedValue(failure);
    await act(async () => {
      await expect(result.current.refreshUser()).rejects.toBe(failure);
    });
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.accessToken).toBe("current-access-token");
    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
  });

  it("clears authentication when the refresh session is rejected", async () => {
    const { result } = await establishedSession();
    authApiMocks.getCurrentUser.mockRejectedValue(new ApiError("Expired", 401));
    authApiMocks.requestAccessTokenRefresh.mockRejectedValue(
      new ApiError("Refresh session revoked", 401),
    );
    await act(async () => {
      await expect(result.current.refreshUser()).rejects.toBeInstanceOf(
        ApiError,
      );
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.permissions).toEqual([]);
    expect(window.sessionStorage.getItem("sehaty.access_token")).toBeNull();
  });

  it("clears authentication if renewed access is still rejected", async () => {
    const { result } = await establishedSession();
    authApiMocks.getCurrentUser.mockRejectedValue(
      new ApiError("Account no longer exists", 401),
    );
    await act(async () => {
      await expect(result.current.refreshUser()).rejects.toBeInstanceOf(
        ApiError,
      );
    });
    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.permissions).toEqual([]);
  });

  it("shares metadata reads between simultaneous reloads", async () => {
    const { result } = await establishedSession();
    authApiMocks.getCurrentUser.mockClear();
    authApiMocks.getPermissions.mockClear();
    let resolve!: (user: AuthUser) => void;
    authApiMocks.getCurrentUser.mockReturnValue(
      new Promise<AuthUser>((done) => {
        resolve = done;
      }),
    );
    await act(async () => {
      const first = result.current.refreshUser();
      const second = result.current.refreshUser();
      expect(first).toBe(second);
      resolve({ ...user, full_name: "Updated Patient" });
      await Promise.all([first, second]);
    });
    expect(authApiMocks.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(authApiMocks.getPermissions).toHaveBeenCalledTimes(1);
  });

  it("uses the latest token even through a previously captured refreshUser callback", async () => {
    const { result } = await establishedSession();
    const refresh = result.current.refreshUser;
    await act(async () => {
      await result.current.refreshAccessToken();
    });
    expect(result.current.refreshUser).toBe(refresh);
    await act(async () => refresh());
    expect(authApiMocks.getCurrentUser).toHaveBeenLastCalledWith(
      "refreshed-access-token",
    );
    expect(authApiMocks.requestAccessTokenRefresh).toHaveBeenCalledTimes(1);
  });

  it("discards a metadata response that finishes after logout", async () => {
    const { result } = await establishedSession();
    let resolve!: (user: AuthUser) => void;
    authApiMocks.getCurrentUser.mockReturnValueOnce(
      new Promise<AuthUser>((done) => {
        resolve = done;
      }),
    );
    let reload!: Promise<void>;
    act(() => {
      reload = result.current.refreshUser();
    });
    await act(async () => result.current.logout());
    await act(async () => {
      resolve({ ...user, roles: ["admin"] });
      await reload;
    });
    expect(result.current.user).toBeNull();
    expect(result.current.permissions).toEqual([]);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("does not renew a logged-out session in response to a late 401 metadata failure", async () => {
    const { result } = await establishedSession();
    let reject!: (error: unknown) => void;
    authApiMocks.getCurrentUser.mockReturnValueOnce(
      new Promise<AuthUser>((_, fail) => {
        reject = fail;
      }),
    );
    let reload!: Promise<void>;
    act(() => {
      reload = result.current.refreshUser();
    });
    await act(async () => result.current.logout());
    await act(async () => {
      reject(new ApiError("Expired", 401));
      await reload;
    });
    expect(authApiMocks.requestAccessTokenRefresh).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("does not overwrite a different login with a previous account's metadata", async () => {
    const { result } = await establishedSession();
    let resolve!: (user: AuthUser) => void;
    const otherUser = { ...user, id: "user-2", email: "other@example.test" };
    authApiMocks.getCurrentUser
      .mockReturnValueOnce(
        new Promise<AuthUser>((done) => {
          resolve = done;
        }),
      )
      .mockResolvedValueOnce(otherUser);
    authApiMocks.login.mockResolvedValue({
      user: otherUser,
      access_token: "other-user-token",
    });
    let reload!: Promise<void>;
    act(() => {
      reload = result.current.refreshUser();
    });
    await act(async () => {
      await result.current.login({
        email: otherUser.email,
        password: "correct-password",
      });
    });
    await act(async () => {
      resolve(user);
      await reload;
    });
    expect(result.current.user?.id).toBe("user-2");
    expect(result.current.accessToken).toBe("other-user-token");
  });

  it("keeps the token and identity consistent if metadata reload completes during a different login", async () => {
    const { result } = await establishedSession();
    const otherUser = { ...user, id: "user-2", email: "other@example.test" };
    let completeLogin!: (user: AuthUser) => void;
    authApiMocks.getCurrentUser
      .mockReturnValueOnce(
        new Promise<AuthUser>((resolve) => {
          completeLogin = resolve;
        }),
      )
      .mockResolvedValueOnce(otherUser);
    authApiMocks.login.mockResolvedValue({
      user: otherUser,
      access_token: "other-user-token",
    });
    let login!: ReturnType<typeof result.current.login>;
    act(() => {
      login = result.current.login({
        email: otherUser.email,
        password: "correct-password",
      });
    });
    await waitFor(() =>
      expect(authApiMocks.getCurrentUser).toHaveBeenLastCalledWith(
        "other-user-token",
      ),
    );
    await act(async () => result.current.refreshUser());
    expect(result.current.user?.id).toBe("user-2");
    expect(result.current.accessToken).toBe("other-user-token");
    await act(async () => {
      completeLogin(otherUser);
      await login;
    });
  });
});
